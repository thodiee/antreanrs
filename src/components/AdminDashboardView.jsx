import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Settings, Film, RefreshCw, Download, Plus, Trash2, Check, AlertTriangle, Layers, Users, Clock, Upload, Image, Video, FileVideo, ArrowUp, ArrowDown, Sparkles, Printer, Sliders, Edit2, KeyRound, Shield, ShieldCheck, Ticket, UserCheck, Monitor, Tv, Maximize2, MoveHorizontal, X, ExternalLink, Volume2, Volume1, VolumeX, Building2, Zap, Lightbulb, Megaphone, QrCode, MapPin, Phone, BedDouble, Activity, CheckCircle2, Minus, Search, Filter, Database, Eye, EyeOff } from 'lucide-react';
import ThermalTicketModal from './ThermalTicketModal';
import { parseVideoUrl } from '../utils/videoHelper';
import { ttsEngine } from '../services/tts';

const DAYS_LIST = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const getCounterNumber = (counterName, defaultNum = 1) => {
  if (counterName === undefined || counterName === null || counterName === '') return defaultNum;
  const match = String(counterName).match(/\d+/);
  return match ? parseInt(match[0], 10) : defaultNum;
};

export default function AdminDashboardView({ hospital, clinics = [], counters = [], tickets = [], history = [], beds: propBeds = [], onUpdateSettings, onResetShift, currentUser }) {
  const [activeTab, setActiveTab] = useState('overview'); // overview, clinics, tv, print, users, beds, reset
  const [hospitalForm, setHospitalForm] = useState(hospital || {});
  const [hospitalLogo, setHospitalLogo] = useState(hospital?.logo || '');
  const [displaySettings, setDisplaySettings] = useState({
    layoutRatio: hospital?.displaySettings?.layoutRatio || '50-50',
    aspectRatio: hospital?.displaySettings?.aspectRatio || '16-9',
    objectFit: hospital?.displaySettings?.objectFit || 'contain',
    position: hospital?.displaySettings?.position || 'right',
    clinicNameFontSize: hospital?.displaySettings?.clinicNameFontSize || '1.35',
    queueNumberFontSize: hospital?.displaySettings?.queueNumberFontSize || '2.7',
    activeCallNumberFontSize: hospital?.displaySettings?.activeCallNumberFontSize || '7.5',
    activeCallDestFontSize: hospital?.displaySettings?.activeCallDestFontSize || '2.25',
    voiceCallFormat: hospital?.displaySettings?.voiceCallFormat || 'counter_only'
  });
  const [addVideoModalOpen, setAddVideoModalOpen] = useState(false);
  const [videoModalUrl, setVideoModalUrl] = useState('');
  const [videoModalDuration, setVideoModalDuration] = useState(0);
  const [customModalDuration, setCustomModalDuration] = useState('');
  const [videoModalVolume, setVideoModalVolume] = useState(30); // 30% default for hospital queue promotion to avoid clashing
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [isResettingShift, setIsResettingShift] = useState(false);
  const [clinicList, setClinicList] = useState(clinics || []);
  const [counterList, setCounterList] = useState(counters || []);
  const [videoList, setVideoList] = useState(hospital?.videoList || []);
  const [infoSlideList, setInfoSlideList] = useState(hospital?.infoSlides || [
    {
      id: 's1',
      tag: 'INFORMASI LAYANAN',
      icon: 'hospital',
      title: hospital?.name ? hospital.name.toUpperCase() : 'INFORMASI LAYANAN',
      subtitle: 'Melayani Sepenuh Hati Dengan Sentuhan Kasih',
      description: 'Kami berkomitmen memberikan pelayanan kesehatan berkualitas tinggi dengan fasilitas modern dan tenaga medis profesional.'
    },
    {
      id: 's2',
      tag: 'ALUR ANTREAN',
      icon: 'ticket',
      title: 'AMBIL TIKET ANTREAN',
      subtitle: 'Gunakan Kiosk Mandiri di Pintu Masuk',
      description: 'Silakan ambil nomor antrean sesuai Poliklinik tujuan Anda dan perhatikan nomor panggil pada Layar Monitor ini.'
    },
    {
      id: 's3',
      tag: 'EDUKASI KESEHATAN',
      icon: 'bulb',
      title: 'JAGA POLA HIDUP SEHAT',
      subtitle: 'Cuci Tangan & Pakai Masker',
      description: 'Selalu terapkan protokol kesehatan, cuci tangan 6 langkah, serta jaga kebersihan di area rumah sakit.'
    }
  ]);

  const [printSettings, setPrintSettings] = useState({
    paperWidth: hospital?.printSettings?.paperWidth || '58mm',
    fontSize: hospital?.printSettings?.fontSize || 'medium',
    copies: hospital?.printSettings?.copies === 'device' ? 'device' : (hospital?.printSettings?.copies !== undefined ? Number(hospital.printSettings.copies) : 'device'),
    showLogo: hospital?.printSettings?.showLogo !== false,
    logoHeight: hospital?.printSettings?.logoHeight || 60,
    headerSubtitle: hospital?.printSettings?.headerSubtitle || 'Sistem Antrean Poliklinik Terpadu',
    hospitalAddress: hospital?.printSettings?.hospitalAddress || '',
    hospitalPhone: hospital?.printSettings?.hospitalPhone || '',
    showAddress: hospital?.printSettings?.showAddress !== false,
    footerText: hospital?.printSettings?.footerText || '* Harap simpan tiket ini hingga dipanggil *\n* Budayakan antre dengan tertib *',
    showQrCode: hospital?.printSettings?.showQrCode !== false,
    qrCodeImage: hospital?.printSettings?.qrCodeImage || '',
    qrCodeSize: hospital?.printSettings?.qrCodeSize || 75,
    qrCodeLabel: hospital?.printSettings?.qrCodeLabel || '',
    showDateTime: hospital?.printSettings?.showDateTime !== false,
    autoPrint: hospital?.printSettings?.autoPrint !== false,
    quickPrint: hospital?.printSettings?.quickPrint !== false
  });
  const [testPrintModal, setTestPrintModal] = useState(false);

  // User Management State
  const [usersList, setUsersList] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    name: '',
    role: 'POLIKLINIK',
    assignedClinicIds: []
  });

  const getAuthHeaders = (additional = {}) => {
    try {
      const saved = localStorage.getItem('antrean_user');
      const token = saved ? JSON.parse(saved)?.token : (currentUser?.token || null);
      return token ? { ...additional, 'Authorization': `Bearer ${token}` } : additional;
    } catch {
      return (currentUser?.token) ? { ...additional, 'Authorization': `Bearer ${currentUser.token}` } : additional;
    }
  };

  const fetchUsers = () => {
    setLoadingUsers(true);
    fetch('/api/users', { headers: getAuthHeaders() })
      .then(res => res.json())
      .then(data => {
        setLoadingUsers(false);
        if (data.success) setUsersList(data.users);
      })
      .catch(err => {
        setLoadingUsers(false);
        console.warn('Fetch users error:', err);
      });
  };

  // Bed Management State & Handlers
  const [bedsList, setBedsList] = useState(propBeds || []);
  const [bedModalOpen, setBedModalOpen] = useState(false);
  const [editingBed, setEditingBed] = useState(null);
  const [bedToDelete, setBedToDelete] = useState(null);
  const [bedDeleting, setBedDeleting] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [userDeleting, setUserDeleting] = useState(false);
  const [bedForm, setBedForm] = useState({
    roomName: '',
    bedClass: 'Kelas 1',
    customClass: '',
    total: 10,
    occupied: 0,
    available: 10,
    gender: 'Semua',
    sortOrder: 0
  });
  const [bedFilterClass, setBedFilterClass] = useState('ALL');
  const [bedSearch, setBedSearch] = useState('');
  const [bedSaving, setBedSaving] = useState(false);
  const [bedConfig, setBedConfig] = useState({
    source: 'local',
    dbHost: '',
    dbPort: '3306',
    dbName: 'sik',
    dbUser: '',
    dbPassword: '',
    hiddenIds: [],
  });
  const [bedConfigSaving, setBedConfigSaving] = useState(false);
  const [khanzaTesting, setKhanzaTesting] = useState(false);
  const [khanzaStatus, setKhanzaStatus] = useState(null);

  useEffect(() => {
    if (propBeds && propBeds.length > 0 && bedConfig.source === 'local') {
      setBedsList(propBeds);
    }
  }, [propBeds]);

  const fetchBeds = (forceRefresh = false) => {
    const qs = forceRefresh ? '?includeHidden=1&refresh=1' : '?includeHidden=1';
    fetch(`/api/beds${qs}`, { headers: getAuthHeaders() })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.beds) {
          setBedsList(data.beds);
        }
        if (data.warning) {
          setKhanzaStatus({ type: 'error', message: `Peringatan API Khanza: ${data.warning}` });
        }
      })
      .catch(err => console.warn('Fetch beds warning:', err));
  };

  const fetchBedConfig = () => {
    fetch('/api/beds/config', { headers: getAuthHeaders() })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.config) {
          setBedConfig({
            source: data.config.source || 'local',
            dbHost: data.config.dbHost || '',
            dbPort: data.config.dbPort || '3306',
            dbName: data.config.dbName || 'sik',
            dbUser: data.config.dbUser || '',
            dbPassword: data.config.dbPassword || '',
            hiddenIds: Array.isArray(data.config.hiddenIds) ? data.config.hiddenIds : [],
          });
        }
      })
      .catch(err => console.warn('Fetch bed config warning:', err));
  };

  useEffect(() => {
    if (activeTab === 'beds') {
      fetchBedConfig();
      fetchBeds();
    }
  }, [activeTab]);

  const saveBedConfig = async (nextCfg, successMsg = 'Pengaturan sumber data tempat tidur disimpan.') => {
    setBedConfigSaving(true);
    setKhanzaStatus(null);
    try {
      const res = await fetch('/api/beds/config', {
        method: 'PUT',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(nextCfg),
      });
      const data = await res.json();
      if (data.success) {
        setBedConfig(data.config);
        fetchBeds(true);
        setKhanzaStatus({ type: 'success', message: successMsg });
      } else {
        setKhanzaStatus({ type: 'error', message: data.error || 'Gagal menyimpan pengaturan.' });
      }
    } catch (err) {
      setKhanzaStatus({ type: 'error', message: 'Gagal terhubung ke server.' });
    } finally {
      setBedConfigSaving(false);
    }
  };

  const handleSwitchBedSource = (nextSource) => {
    if (nextSource === bedConfig.source) return;
    if (nextSource === 'khanza' && (!bedConfig.dbHost.trim() || !bedConfig.dbName.trim() || !bedConfig.dbUser.trim())) {
      setBedConfig(prev => ({ ...prev, source: 'khanza' }));
      setKhanzaStatus({ type: 'error', message: 'Lengkapi Alamat IP, Nama Database, Username, dan Password DB Khanza lalu klik "Simpan & Sinkronkan".' });
      return;
    }
    const nextCfg = { ...bedConfig, source: nextSource };
    setBedConfig(nextCfg);
    saveBedConfig(
      nextCfg,
      nextSource === 'khanza'
        ? 'Berhasil beralih ke mode Database SIMRS Khanza.'
        : 'Berhasil beralih ke mode Database Lokal (Editable).'
    );
  };

  const handleTestKhanzaConnection = async () => {
    setKhanzaTesting(true);
    setKhanzaStatus(null);
    try {
      const res = await fetch('/api/beds/test-khanza', {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dbHost: bedConfig.dbHost,
          dbPort: bedConfig.dbPort,
          dbName: bedConfig.dbName,
          dbUser: bedConfig.dbUser,
          dbPassword: bedConfig.dbPassword,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setKhanzaStatus({
          type: 'success',
          message: `Koneksi berhasil! Ditemukan ${data.count} ruangan/kelas dari SIMRS Khanza.`,
        });
      } else {
        setKhanzaStatus({ type: 'error', message: data.error || 'Gagal terhubung ke API Khanza.' });
      }
    } catch (err) {
      setKhanzaStatus({ type: 'error', message: 'Gagal menghubungi server untuk tes koneksi.' });
    } finally {
      setKhanzaTesting(false);
    }
  };

  const handleToggleBedHidden = (bedId) => {
    const idStr = String(bedId);
    const exists = bedConfig.hiddenIds.includes(idStr);
    const nextHiddenIds = exists
      ? bedConfig.hiddenIds.filter(id => id !== idStr)
      : [...bedConfig.hiddenIds, idStr];
    const nextCfg = { ...bedConfig, hiddenIds: nextHiddenIds };
    setBedConfig(nextCfg);
    saveBedConfig(
      nextCfg,
      exists ? 'Ruangan ditampilkan kembali di layar TV.' : 'Ruangan disembunyikan dari layar TV.'
    );
  };

  const handleOpenAddBed = () => {
    setEditingBed(null);
    setBedForm({
      roomName: '',
      bedClass: 'Kelas 1',
      customClass: '',
      total: 10,
      occupied: 0,
      available: 10,
      gender: 'Semua',
      sortOrder: (bedsList.length + 1)
    });
    setBedModalOpen(true);
  };

  const handleOpenEditBed = (bed) => {
    setEditingBed(bed);
    const standardClasses = ['VVIP', 'VIP', 'Kelas 1', 'Kelas 2', 'Kelas 3', 'ICU', 'NICU/PICU', 'Isolasi'];
    const isCustom = !standardClasses.includes(bed.bedClass);
    setBedForm({
      roomName: bed.roomName || '',
      bedClass: isCustom ? 'CUSTOM' : bed.bedClass,
      customClass: isCustom ? bed.bedClass : '',
      total: Number(bed.total) || 0,
      occupied: Number(bed.occupied) || 0,
      available: Number(bed.available) || 0,
      gender: bed.gender || 'Semua',
      sortOrder: Number(bed.sortOrder) || 0
    });
    setBedModalOpen(true);
  };

  const handleSaveBed = async (e) => {
    e?.preventDefault();
    const finalClass = bedForm.bedClass === 'CUSTOM' ? bedForm.customClass.trim() : bedForm.bedClass;
    if (!bedForm.roomName.trim()) {
      alert('Nama tempat tidur / ruangan wajib diisi.');
      return;
    }
    if (!finalClass) {
      alert('Kelas perawatan wajib diisi.');
      return;
    }

    setBedSaving(true);

    const occ = Math.max(0, parseInt(bedForm.occupied) || 0);
    const avail = Math.max(0, parseInt(bedForm.available) || 0);
    const tot = bedForm.total !== undefined ? Math.max(0, parseInt(bedForm.total) || 0) : (occ + avail);

    const payload = {
      roomName: bedForm.roomName.trim(),
      bedClass: finalClass,
      total: tot,
      occupied: occ,
      available: avail,
      gender: bedForm.gender,
      sortOrder: Number(bedForm.sortOrder) || 0
    };

    try {
      const url = editingBed ? `/api/beds/${editingBed.id}` : '/api/beds';
      const method = editingBed ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        fetchBeds();
        setBedModalOpen(false);
      } else {
        alert(data.error || 'Gagal menyimpan data tempat tidur.');
      }
    } catch (err) {
      console.error('Save bed error:', err);
      alert('Gagal menghubungi server.');
    } finally {
      setBedSaving(false);
    }
  };

  const handleDeleteBed = (bed) => {
    setBedToDelete(bed);
  };

  const handleConfirmDeleteBed = async () => {
    if (!bedToDelete) return;
    setBedDeleting(true);
    try {
      const res = await fetch(`/api/beds/${bedToDelete.id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setBedsList(prev => prev.filter(b => b.id !== bedToDelete.id));
        showToast(`Data tempat tidur '${bedToDelete.roomName}' (${bedToDelete.bedClass}) berhasil dihapus.`);
        setBedToDelete(null);
        if (bedModalOpen && editingBed?.id === bedToDelete.id) {
          setBedModalOpen(false);
          setEditingBed(null);
        }
      } else {
        showToast(data.error || 'Gagal menghapus data tempat tidur.', 'danger');
      }
    } catch (err) {
      console.error('Delete bed error:', err);
      showToast('Gagal menghubungi server untuk menghapus data.', 'danger');
    } finally {
      setBedDeleting(false);
    }
  };

  const handleQuickUpdateBed = async (bed, changeOcc, changeAvail) => {
    const curOcc = Number(bed.occupied) || 0;
    const curAvail = Number(bed.available) || 0;
    const curTot = Number(bed.total) || (curOcc + curAvail);

    let newOcc = Math.max(0, curOcc + changeOcc);
    let newAvail = Math.max(0, curAvail + changeAvail);
    let newTot = curTot;

    if (changeOcc !== 0 && changeAvail === 0) {
      newAvail = Math.max(0, newTot - newOcc);
    } else if (changeAvail !== 0 && changeOcc === 0) {
      newOcc = Math.max(0, newTot - newAvail);
    }

    setBedsList(prev => prev.map(b => b.id === bed.id ? { ...b, occupied: newOcc, available: newAvail, total: newTot } : b));

    try {
      await fetch(`/api/beds/${bed.id}/quick-update`, {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ occupied: newOcc, available: newAvail, total: newTot })
      });
    } catch (err) {
      console.warn('Quick update bed error:', err);
      fetchBeds();
    }
  };

  // Synchronize incoming props when loaded or updated asynchronously from backend
  useEffect(() => {
    if (hospital) {
      setHospitalForm(hospital);
      if (hospital.logo !== undefined) setHospitalLogo(hospital.logo);
      if (hospital.videoList) setVideoList(hospital.videoList);
      if (hospital.infoSlides) setInfoSlideList(hospital.infoSlides);
      if (hospital.runningText !== undefined) setRunningText(hospital.runningText);
      if (hospital.printSettings) {
        setPrintSettings(prev => ({
          ...prev,
          ...hospital.printSettings
        }));
      }
      if (hospital.displaySettings) {
        setDisplaySettings(prev => ({
          ...prev,
          ...hospital.displaySettings
        }));
      }
    }
  }, [hospital]);

  useEffect(() => {
    if (clinics && clinics.length > 0) {
      setClinicList(clinics);
    }
  }, [clinics]);

  useEffect(() => {
    if (counters && counters.length > 0) {
      setCounterList(counters);
    }
  }, [counters]);

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab]);

  const handleOpenAddUser = () => {
    setEditingUser(null);
    setUserForm({
      username: '',
      password: '',
      name: '',
      role: 'POLIKLINIK',
      allowedPages: ['kiosk', 'officer'],
      assignedKioskClinicIds: [],
      assignedClinicIds: []
    });
    setUserModalOpen(true);
  };

  const handleOpenEditUser = (user) => {
    setEditingUser(user);
    const clinicIds = Array.isArray(user.assignedClinicIds) && user.assignedClinicIds.length > 0
      ? user.assignedClinicIds
      : (user.assignedClinicId ? user.assignedClinicId.split(',').map(s => s.trim()).filter(Boolean) : []);

    const kioskClinicIds = Array.isArray(user.assignedKioskClinicIds) && user.assignedKioskClinicIds.length > 0
      ? user.assignedKioskClinicIds
      : (user.assigned_kiosk_clinic_ids ? user.assigned_kiosk_clinic_ids.split(',').map(s => s.trim()).filter(Boolean) : []);

    const pages = Array.isArray(user.allowedPages) && user.allowedPages.length > 0
      ? user.allowedPages
      : (user.allowed_pages ? user.allowed_pages.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : (
        user.role === 'ADMIN' ? ['kiosk', 'officer', 'tv', 'admin'] : (user.role === 'PENDAFTARAN' ? ['kiosk'] : ['officer'])
      ));

    setUserForm({
      username: user.username,
      password: '',
      name: user.name,
      role: user.role || 'POLIKLINIK',
      allowedPages: pages,
      assignedKioskClinicIds: kioskClinicIds,
      assignedClinicIds: clinicIds
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!userForm.name) return;
    if (!userForm.allowedPages || userForm.allowedPages.length === 0) {
      showToast('Pilih minimal 1 hak akses halaman untuk akun ini.', 'danger');
      return;
    }

    try {
      const clinicIdStr = userForm.assignedClinicIds.length > 0 ? userForm.assignedClinicIds.join(',') : null;
      let computedRole = userForm.role || 'POLIKLINIK';
      if (userForm.allowedPages.includes('admin')) {
        computedRole = 'ADMIN';
      } else if (userForm.allowedPages.includes('officer')) {
        computedRole = 'POLIKLINIK';
      } else if (userForm.allowedPages.includes('kiosk')) {
        computedRole = 'PENDAFTARAN';
      }

      if (editingUser) {
        // Edit existing
        if (userForm.password && userForm.password.trim().length < 6) {
          showToast('Password baru minimal terdiri dari 6 karakter.', 'danger');
          return;
        }
        const res = await fetch(`/api/users/${editingUser.id}`, {
          method: 'PUT',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            name: userForm.name,
            role: computedRole,
            allowedPages: userForm.allowedPages,
            assignedKioskClinicIds: userForm.assignedKioskClinicIds,
            assignedClinicIds: userForm.assignedClinicIds,
            assignedClinicId: clinicIdStr,
            password: userForm.password ? userForm.password : undefined
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast('Data pengguna & hak akses berhasil diperbarui!');
          setUserModalOpen(false);
          fetchUsers();
        } else {
          showToast(data.error || 'Gagal memperbarui pengguna.', 'danger');
        }
      } else {
        // Create new
        if (!userForm.username || !userForm.password) {
          showToast('Username dan password wajib diisi untuk pengguna baru.', 'danger');
          return;
        }
        if (userForm.password.trim().length < 6) {
          showToast('Password minimal terdiri dari 6 karakter.', 'danger');
          return;
        }
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            username: userForm.username,
            password: userForm.password,
            name: userForm.name,
            role: computedRole,
            allowedPages: userForm.allowedPages,
            assignedKioskClinicIds: userForm.assignedKioskClinicIds,
            assignedClinicIds: userForm.assignedClinicIds,
            assignedClinicId: clinicIdStr
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast('Pengguna baru & hak akses berhasil ditambahkan!');
          setUserModalOpen(false);
          fetchUsers();
        } else {
          showToast(data.error || 'Gagal menambahkan pengguna.', 'danger');
        }
      }
    } catch (err) {
      showToast('Gagal menghubungi server.', 'danger');
    }
  };

  const handleDeleteUser = (user) => {
    setUserToDelete(user);
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    setUserDeleting(true);
    try {
      const res = await fetch(`/api/users/${userToDelete.id}`, { 
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Pengguna "${userToDelete.name}" (${userToDelete.username}) berhasil dihapus.`);
        setUserToDelete(null);
        fetchUsers();
      } else {
        showToast(data.error || 'Gagal menghapus pengguna.', 'danger');
      }
    } catch (err) {
      showToast('Gagal menghubungi server.', 'danger');
    } finally {
      setUserDeleting(false);
    }
  };

  const [runningText, setRunningText] = useState(hospital?.runningText || '');
  const [notice, setNotice] = useState(null);

  const today = new Date().toLocaleDateString('en-CA');
  const getNormalizedDate = (d) => {
    if (!d) return today;
    if (typeof d === 'string') return d.split('T')[0];
    try {
      return new Date(d).toLocaleDateString('en-CA');
    } catch {
      return today;
    }
  };
  const todayTickets = tickets.filter(t => getNormalizedDate(t.date) === today);

  const totalTaken = todayTickets.length;
  const totalCompleted = todayTickets.filter(t => t.status === 'COMPLETED').length;
  const totalSkipped = todayTickets.filter(t => t.status === 'SKIPPED').length;
  const totalWaiting = todayTickets.filter(t => t.status === 'WAITING').length;

  const showToast = (msg, type = 'success') => {
    setNotice({ msg, type });
    setTimeout(() => setNotice(null), 3500);
  };

  const handleSaveHospital = () => {
    onUpdateSettings({
      hospital: { ...hospitalForm, runningText, logo: hospitalLogo, printSettings, displaySettings },
      videos: videoList,
      infoSlides: infoSlideList
    }, (res) => {
      if (res.success) showToast('Pengaturan Layar TV & Media Promosi berhasil disimpan!');
      else showToast(res.error || 'Gagal menyimpan pengaturan.', 'danger');
    });
  };

  const handleSavePrintSettings = () => {
    onUpdateSettings({
      hospital: { ...hospitalForm, runningText, logo: hospitalLogo, printSettings },
      videos: videoList,
      infoSlides: infoSlideList
    }, (res) => {
      if (res.success) showToast('Pengaturan Format Cetak Tiket & Kiosk berhasil disimpan!');
      else showToast(res.error || 'Gagal menyimpan pengaturan cetak.', 'danger');
    });
  };

  const handleMoveClinic = (index, dir) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= clinicList.length) return;
    const updated = [...clinicList];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    const reordered = updated.map((c, i) => ({ ...c, sortOrder: i + 1 }));
    setClinicList(reordered);
    showToast('Urutan poliklinik diperbarui. Tekan "Simpan Perubahan" untuk menyimpan.');
  };

  const handleToggleClinicDay = (clinicId, day) => {
    setClinicList(clinicList.map(c => {
      if (c.id !== clinicId) return c;
      const currentDaysStr = c.scheduleDays || 'Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu';
      const currentDaysArr = currentDaysStr.split(',').map(s => s.trim());
      let newDays;
      if (currentDaysArr.includes(day)) {
        newDays = currentDaysArr.filter(d => d !== day);
      } else {
        newDays = [...currentDaysArr, day];
      }
      return { ...c, scheduleDays: newDays.join(',') };
    }));
  };

  const handleAddInfoSlide = () => {
    const newSlide = {
      id: `s_${Date.now()}`,
      tag: 'INFORMASI BARU',
      icon: 'announcement',
      title: 'JUDUL INFORMASI RS',
      subtitle: 'Subtitle / Slogan Informasi',
      description: 'Tuliskan deskripsi teks informasi edukasi atau pengumuman rumah sakit di sini.'
    };
    setInfoSlideList([...infoSlideList, newSlide]);
    showToast('Slide kartu informasi baru ditambahkan!');
  };

  const handleDeleteInfoSlide = (id) => {
    if (infoSlideList.length <= 1) {
      showToast('Minimal harus ada 1 slide informasi TV.', 'danger');
      return;
    }
    setInfoSlideList(infoSlideList.filter(s => s.id !== id));
    showToast('Slide informasi dihapus.');
  };

  const handleUpdateInfoSlideField = (id, field, val) => {
    setInfoSlideList(infoSlideList.map(s => s.id === id ? { ...s, [field]: val } : s));
  };

  const handleLogoFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Ukuran file logo terlalu besar (maksimal 10MB).', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setHospitalLogo(reader.result);
      showToast('Logo berhasil diunggah! Tekan "Simpan Pengaturan TV" untuk menyimpan.');
    };
    reader.readAsDataURL(file);
  };

  const handleQrCodeFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran file QR Code terlalu besar (maksimal 5MB).', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPrintSettings(prev => ({ ...prev, qrCodeImage: reader.result, showQrCode: true }));
      showToast('Gambar QR Code berhasil diunggah! Tekan "Simpan Pengaturan Format Struk" untuk menyimpan.');
    };
    reader.readAsDataURL(file);
    if (e.target) e.target.value = '';
  };

  const handleRemoveQrCode = () => {
    setPrintSettings(prev => ({ ...prev, qrCodeImage: '' }));
    showToast('Gambar QR Code dihapus.');
  };

  const [isUploadingVideo, setIsUploadingVideo] = useState(false);

  const handleVideoFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    for (const file of files) {
      setIsUploadingVideo(true);
      showToast(`Mengunggah "${file.name}"... Mohon tunggu.`);

      try {
        const formData = new FormData();
        formData.append('video', file);
        formData.append('title', file.name.replace(/\.[^/.]+$/, ''));

        const res = await fetch('/api/upload-video', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: formData
        });

        const data = await res.json();
        if (data.success && data.video) {
          setVideoList(prev => [...prev, data.video]);
          showToast(`Video "${data.video.title}" berhasil diunggah! Tekan "Simpan Pengaturan TV" untuk menyimpan ke database.`);
        } else {
          showToast(data.error || `Gagal mengunggah ${file.name}`, 'danger');
        }
      } catch (err) {
        console.error('Upload video error:', err);
        showToast(`Gagal mengunggah file ${file.name}. Periksa koneksi ke server.`, 'danger');
      } finally {
        setIsUploadingVideo(false);
      }
    }

    if (e.target) e.target.value = '';
  };

  const handleJumpVideo = (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= videoList.length || fromIndex === toIndex) return;
    const updated = [...videoList];
    const [movedItem] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, movedItem);
    const reindexed = updated.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    setVideoList(reindexed);
    showToast(`Video "${movedItem.title}" dipindahkan ke urutan #${toIndex + 1}!`);
  };

  const handleMoveVideo = (index, dir) => {
    handleJumpVideo(index, index + dir);
  };

  const handleOpenAddVideoModal = () => {
    setVideoModalUrl('');
    setVideoModalTitle('');
    setVideoModalDuration(0); // 0 = Putar sampai selesai (Otomatis)
    setCustomModalDuration('');
    setVideoModalVolume(30); // Default 30% pelan agar suara nomor antrean jelas
    setAddVideoModalOpen(true);
  };

  const [isResolvingVideo, setIsResolvingVideo] = useState(false);

  const handleConfirmAddVideo = async (e) => {
    e?.preventDefault();
    if (!videoModalUrl.trim()) {
      showToast('Harap masukkan URL video.', 'danger');
      return;
    }
    
    setIsResolvingVideo(true);
    let finalUrl = videoModalUrl.trim();
    let finalTitle = videoModalTitle.trim();
    let finalThumbnail = null;

    try {
      const res = await fetch(`/api/resolve-video-url?url=${encodeURIComponent(finalUrl)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.resolvedUrl) finalUrl = data.resolvedUrl;
        if (data.title && !finalTitle) {
          finalTitle = data.title.length > 60 ? `${data.title.substr(0, 60)}...` : data.title;
        }
        if (data.thumbnailUrl) finalThumbnail = data.thumbnailUrl;
      }
    } catch (err) {
      console.warn('Resolve video URL warning:', err);
    } finally {
      setIsResolvingVideo(false);
    }

    const parsed = parseVideoUrl(finalUrl);
    let defaultTitle = 'Video Promosi';
    if (parsed.type === 'youtube') defaultTitle = 'Video YouTube Promosi';
    else if (parsed.type === 'tiktok') defaultTitle = 'Video TikTok Promosi';
    else if (parsed.type === 'instagram') defaultTitle = 'Video Instagram Reels';
    else if (parsed.type === 'gdrive') defaultTitle = 'Video Google Drive';

    const resolvedDuration = videoModalDuration === 'custom'
      ? (parseInt(customModalDuration) || 0)
      : (parseInt(videoModalDuration) || 0);

    const resolvedVolume = (videoModalVolume !== undefined && !isNaN(parseInt(videoModalVolume)))
      ? Math.max(0, Math.min(100, parseInt(videoModalVolume)))
      : 30;

    const newVid = {
      id: `v_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: finalTitle || defaultTitle,
      url: finalUrl,
      duration: resolvedDuration,
      volume: resolvedVolume,
      thumbnailUrl: finalThumbnail
    };
    setVideoList(prev => [...prev, newVid]);
    setAddVideoModalOpen(false);
    showToast(`Video "${newVid.title}" (Volume: ${resolvedVolume}%) berhasil ditambahkan ke playlist!`);
  };

  const handleSetAllVideosDuration = (d) => {
    if (videoList.length === 0) return;
    setVideoList(videoList.map(v => ({ ...v, duration: d })));
    const label = d === 0 ? 'Putar Sampai Selesai (Otomatis)' : `${d} detik`;
    showToast(`Semua video diatur ke: ${label}`);
  };

  const handleSetAllVideosVolume = (vol) => {
    if (videoList.length === 0) return;
    const clamped = Math.max(0, Math.min(100, parseInt(vol) || 0));
    setVideoList(videoList.map(v => ({ ...v, volume: clamped })));
    const label = clamped === 0 ? 'Bisu (0% / Mute)' : `${clamped}%`;
    showToast(`Volume semua video diatur ke: ${label}. Jangan lupa tekan "Simpan Pengaturan TV"`);
  };

  const handleDeleteVideo = (id) => {
    setVideoList(prev => prev.filter(v => v.id !== id));
    showToast('Video dihapus dari playlist TV.');
  };

  const handleSaveClinics = () => {
    // Generate counters synced from clinics so counters list stays in sync
    const syncedCounters = clinicList.map((c, idx) => {
      const num = getCounterNumber(c.counterName, idx + 1);
      return {
        id: `cnt_${c.id}`,
        name: `Loket ${num}`,
        clinicId: c.id
      };
    });

    onUpdateSettings({ 
      clinics: clinicList.map((c, idx) => ({
        ...c,
        counterName: `Loket ${getCounterNumber(c.counterName, idx + 1)}`
      })),
      counters: syncedCounters
    }, (res) => {
      if (res.success) showToast('Katalog Poliklinik & Pengaturan Nomor Loket berhasil disimpan!');
      else showToast(res.error || 'Gagal menyimpan pengaturan.', 'danger');
    });
  };

  const handleUpdateClinicCounterNumber = (clinicId, numValue) => {
    const parsed = numValue === '' ? '' : Math.max(1, parseInt(numValue, 10) || 1);
    const formatted = parsed === '' ? '' : `Loket ${parsed}`;
    setClinicList(clinicList.map(c => c.id === clinicId ? { ...c, counterName: formatted } : c));
  };

  const handleAutoSequenceLoket = () => {
    const resequenced = clinicList.map((c, idx) => ({
      ...c,
      counterName: `Loket ${idx + 1}`
    }));
    setClinicList(resequenced);
    showToast(`Semua nomor loket berhasil diurutkan berurutan (1 s/d ${clinicList.length})!`);
  };

  const handleAddCounter = () => {
    const newCounter = {
      id: `l_${Date.now()}`,
      name: `Loket ${counterList.length + 1}`,
      clinicId: clinicList[0]?.id || null
    };
    setCounterList([...counterList, newCounter]);
    showToast('Loket tugas baru ditambahkan! Tekan "Simpan Perubahan" untuk menyimpan.');
  };

  const handleDeleteCounter = (id) => {
    setCounterList(counterList.filter(c => c.id !== id));
    showToast('Loket dihapus.');
  };

  const handleUpdateCounterField = (id, field, value) => {
    setCounterList(counterList.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const handleAddClinic = () => {
    const newId = `c_${Date.now()}`;
    const usedNumbers = clinicList.map((c, i) => getCounterNumber(c.counterName, i + 1));
    let nextNum = 1;
    while (usedNumbers.includes(nextNum)) {
      nextNum++;
    }
    const newClinic = {
      id: newId,
      name: 'Poliklinik Baru',
      prefix: 'X',
      quota: 30,
      active: true,
      description: 'Deskripsi poliklinik',
      counterName: `Loket ${nextNum}`
    };
    setClinicList([...clinicList, newClinic]);
  };

  const handleToggleClinicActive = (id) => {
    setClinicList(clinicList.map(c => c.id === id ? { ...c, active: !c.active } : c));
  };

  const handleUpdateClinicField = (id, field, value) => {
    setClinicList(clinicList.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const handleDeleteClinic = (id) => {
    const target = clinicList.find(c => c.id === id);
    if (!target) return;
    setClinicList(clinicList.filter(c => c.id !== id));
    showToast(`Poliklinik '${target.name}' dihapus. Tekan "Simpan Perubahan" untuk menyimpan ke database.`);
  };

  const handleExportCSV = () => {
    window.open('/api/reports/export-csv', '_blank');
  };

  const handleTriggerShiftReset = () => {
    setShowResetConfirmModal(true);
  };

  const handleExecuteShiftReset = () => {
    setIsResettingShift(true);
    onResetShift((res) => {
      setIsResettingShift(false);
      setShowResetConfirmModal(false);
      if (res && res.success) {
        showToast('Shift antrean berhasil di-reset! Seluruh nomor antrean poliklinik kembali mulai dari nomor 001.');
      } else {
        showToast(res?.error || 'Gagal me-reset shift antrean.', 'danger');
      }
    });
  };

  return (
    <div className="admin-container">
      {notice && (
        <div style={{
          background: notice.type === 'danger' ? '#fef2f2' : '#ecfdf5',
          color: notice.type === 'danger' ? '#b91c1c' : '#047857',
          padding: '1rem', borderRadius: '12px', fontWeight: '700', border: '1px solid #a7f3d0'
        }}>
          {notice.msg}
        </div>
      )}

      {/* Admin Navigation Header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', background: 'white', padding: '1.25rem 1.5rem', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>
              Dasbor Back-Office Administrator
            </h2>
            <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
              Kelola Pengguna & Hak Akses, Poliklinik, Pengaturan Cetak, Media TV, & Laporan Operasional
            </p>
          </div>

          {currentUser && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f8fafc', padding: '6px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.8rem', fontWeight: '700', color: '#334155' }}>
              <ShieldCheck size={16} color="#15803d" />
              <span>Login: <strong>{currentUser.name}</strong> ({currentUser.role})</span>
            </div>
          )}
        </div>

        {/* Tab Buttons Navigation Bar (Fully Responsive & Wrap-Friendly) */}
        <div className="admin-tabs-bar" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', background: '#f8fafc', padding: '6px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <button
            className={`view-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <LayoutDashboard size={16} /> Laporan & Ringkasan
          </button>
          <button
            className={`view-btn ${activeTab === 'clinics' ? 'active' : ''}`}
            onClick={() => setActiveTab('clinics')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <Layers size={16} /> Katalog Poli & Kuota
          </button>
          <button
            className={`view-btn ${activeTab === 'tv' ? 'active' : ''}`}
            onClick={() => setActiveTab('tv')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <Film size={16} /> Pengaturan Display TV
          </button>
          <button
            className={`view-btn ${activeTab === 'print' ? 'active' : ''}`}
            onClick={() => setActiveTab('print')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <Printer size={16} /> Layout Cetak Tiket
          </button>
          <button
            className={`view-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <Users size={16} /> Manajemen Pengguna
          </button>
          <button
            className={`view-btn ${activeTab === 'beds' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('beds');
              fetchBeds();
            }}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <BedDouble size={16} /> Ketersediaan Kamar / TT
          </button>
          <button
            className={`view-btn ${activeTab === 'reset' ? 'active' : ''}`}
            onClick={() => setActiveTab('reset')}
            style={{ fontWeight: '700', borderRadius: '8px' }}
          >
            <RefreshCw size={16} /> Reset Shift Antrean
          </button>
        </div>
      </div>

      {/* TAB 1: OVERVIEW & REPORTS */}
      {activeTab === 'overview' && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#15803d' }}>
                <Users size={26} />
              </div>
              <div>
                <div className="stat-val">{totalTaken}</div>
                <div className="stat-lbl">Total Tiket Hari Ini</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#10b981' }}>
                <Check size={26} />
              </div>
              <div>
                <div className="stat-val">{totalCompleted}</div>
                <div className="stat-lbl">Selesai diperiksa</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#f59e0b' }}>
                <Clock size={26} />
              </div>
              <div>
                <div className="stat-val">{totalWaiting}</div>
                <div className="stat-lbl">Sedang Menunggu</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#ef4444' }}>
                <AlertTriangle size={26} />
              </div>
              <div>
                <div className="stat-val">{totalSkipped}</div>
                <div className="stat-lbl">Dilewati (Skip)</div>
              </div>
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card-header">
              <h2>Laporan Per Kategori Poliklinik Hari Ini ({today})</h2>
              <button className="btn-primary" onClick={handleExportCSV}>
                <Download size={16} /> Ekspor Laporan Pasien (CSV)
              </button>
            </div>

            <table className="table-custom">
              <thead>
                <tr>
                  <th>Poliklinik</th>
                  <th>Prefix</th>
                  <th>Total Diambil</th>
                  <th>Selesai</th>
                  <th>Dilewati</th>
                  <th>Menunggu</th>
                  <th>Batas Kuota</th>
                </tr>
              </thead>
              <tbody>
                {clinics.map((c) => {
                  const list = todayTickets.filter(t => t.clinicId === c.id);
                  return (
                    <tr key={c.id}>
                      <td style={{ fontWeight: '700' }}>{c.name}</td>
                      <td><span style={{ fontWeight: '800', color: '#15803d' }}>[{c.prefix}]</span></td>
                      <td>{list.length} Pasien</td>
                      <td><span style={{ color: '#047857', fontWeight: '700' }}>{list.filter(t => t.status === 'COMPLETED').length}</span></td>
                      <td><span style={{ color: '#b91c1c', fontWeight: '700' }}>{list.filter(t => t.status === 'SKIPPED').length}</span></td>
                      <td><span style={{ color: '#b45309', fontWeight: '700' }}>{list.filter(t => t.status === 'WAITING').length}</span></td>
                      <td>{c.quota} Pasien/hari</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table 2: Detailed Patient Registrations Stored in DB */}
          <div className="admin-card" style={{ marginTop: '1.5rem' }}>
            <div className="admin-card-header">
              <h2>Daftar Identitas Pasien Terdaftar di Database ({todayTickets.length} Pasien)</h2>
            </div>

            <table className="table-custom">
              <thead>
                <tr>
                  <th>No. Antrean</th>
                  <th>Nama Pasien</th>
                  <th>NIK / No. RM</th>
                  <th>No. Telepon / WA</th>
                  <th>Jenis Penjamin</th>
                  <th>Poliklinik</th>
                  <th>Jam Terdaftar</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {todayTickets.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', color: '#94a3b8', padding: '2rem' }}>
                      Belum ada data pasien terdaftar hari ini.
                    </td>
                  </tr>
                ) : (
                  todayTickets.map((t) => (
                    <tr key={t.id}>
                      <td style={{ fontWeight: '800', color: '#15803d' }}>{t.ticketNumber}</td>
                      <td style={{ fontWeight: '700', color: '#0f172a' }}>{t.patientName || 'Pasien Umum'}</td>
                      <td>{t.nik !== '-' ? t.nik : (t.norm !== '-' ? t.norm : '-')}</td>
                      <td>{t.phone || '-'}</td>
                      <td>
                        <span style={{ fontSize: '0.75rem', fontWeight: '800', background: t.patientType === 'BPJS' ? '#ecfdf5' : '#fef3c7', color: t.patientType === 'BPJS' ? '#166534' : '#b45309', padding: '2px 8px', borderRadius: '8px' }}>
                          {t.patientType || 'BPJS'}
                        </span>
                      </td>
                      <td>{t.clinicName}</td>
                      <td>{new Date(t.createdAt).toLocaleTimeString('id-ID')}</td>
                      <td>
                        <span style={{
                          padding: '3px 8px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: '700',
                          background: t.status === 'WAITING' ? '#fef3c7' : t.status === 'CALLED' ? '#ecfdf5' : t.status === 'COMPLETED' ? '#d1fae5' : '#fee2e2',
                          color: t.status === 'WAITING' ? '#d97706' : t.status === 'CALLED' ? '#15803d' : t.status === 'COMPLETED' ? '#047857' : '#b91c1c'
                        }}>
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: POLIKLINIK & QUOTA CATALOG SETUP */}
      {activeTab === 'clinics' && (
        <>
          <div className="admin-card">
          <div className="admin-card-header">
            <h2>Katalog Poliklinik & Pengaturan Kuota Antrean (CAT 01 & INV 01)</h2>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-primary" style={{ background: '#0d9488' }} onClick={handleAddClinic}>
                <Plus size={16} /> Tambah Poli
              </button>
              <button className="btn-primary" onClick={handleSaveClinics}>
                <Check size={16} /> Simpan Perubahan
              </button>
            </div>
          </div>

          <table className="table-custom">
            <thead>
              <tr>
                <th>Urutan TV</th>
                <th>Status</th>
                <th>Prefix</th>
                <th>Nama Poliklinik</th>
                <th>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                    <span>Nomor Loket</span>
                    <button
                      type="button"
                      onClick={handleAutoSequenceLoket}
                      style={{
                        fontSize: '0.68rem',
                        padding: '2px 7px',
                        background: '#ecfdf5',
                        color: '#15803d',
                        border: '1px solid #86efac',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: '800',
                        whiteSpace: 'nowrap'
                      }}
                      title="Klik untuk mengurutkan nomor loket otomatis 1, 2, 3... berurutan"
                    >
                      ⚡ Urutkan 1..N
                    </button>
                  </div>
                </th>
                <th>Jadwal Buka Operasional (Hari)</th>
                <th>Kuota Pasien</th>
                <th>Buka / Tutup</th>
                <th style={{ textAlign: 'center' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {clinicList.map((c, idx) => {
                const currentDaysStr = c.scheduleDays || 'Senin,Selasa,Rabu,Kamis,Jumat,Sabtu,Minggu';
                const activeDaysArr = currentDaysStr.split(',').map(s => s.trim());

                return (
                  <tr key={c.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          onClick={() => handleMoveClinic(idx, -1)}
                          disabled={idx === 0}
                          style={{ padding: '4px', background: idx === 0 ? '#f1f5f9' : '#ecfdf5', color: idx === 0 ? '#cbd5e1' : '#15803d', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: idx === 0 ? 'not-allowed' : 'pointer' }}
                          title="Naikkan Urutan Tampilan Poli di TV"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <span style={{ fontWeight: '800', fontSize: '0.9rem', color: '#0f172a', minWidth: '22px', textAlign: 'center' }}>
                          #{idx + 1}
                        </span>
                        <button
                          onClick={() => handleMoveClinic(idx, 1)}
                          disabled={idx === clinicList.length - 1}
                          style={{ padding: '4px', background: idx === clinicList.length - 1 ? '#f1f5f9' : '#ecfdf5', color: idx === clinicList.length - 1 ? '#cbd5e1' : '#15803d', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: idx === clinicList.length - 1 ? 'not-allowed' : 'pointer' }}
                          title="Turunkan Urutan Tampilan Poli di TV"
                        >
                          <ArrowDown size={14} />
                        </button>
                      </div>
                    </td>

                    <td>
                      <span style={{ padding: '4px 8px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: '700', background: c.active ? '#d1fae5' : '#fee2e2', color: c.active ? '#047857' : '#b91c1c' }}>
                        {c.active ? 'AKTIF' : 'TUTUP'}
                      </span>
                    </td>

                    <td>
                      <input
                        type="text"
                        maxLength="2"
                        value={c.prefix}
                        onChange={(e) => handleUpdateClinicField(c.id, 'prefix', e.target.value.toUpperCase())}
                        style={{ width: '45px', padding: '4px 6px', textAlign: 'center', fontWeight: '800', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                      />
                    </td>

                    <td>
                      <input
                        type="text"
                        value={c.name}
                        onChange={(e) => handleUpdateClinicField(c.id, 'name', e.target.value)}
                        style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: '600' }}
                      />
                    </td>

                    <td>
                      {(() => {
                        const currentNum = getCounterNumber(c.counterName, idx + 1);
                        // Calculate usage across clinicList to show if room is shared
                        const sharedClinics = clinicList.filter((other, i) => other.id !== c.id && getCounterNumber(other.counterName, i + 1) === currentNum);
                        const isShared = sharedClinics.length > 0;

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              border: isShared ? '1.5px solid #60a5fa' : '1px solid #cbd5e1',
                              borderRadius: '8px',
                              overflow: 'hidden',
                              background: '#ffffff',
                              boxShadow: isShared ? '0 1px 3px rgba(37, 99, 235, 0.12)' : 'none'
                            }}>
                              <span style={{
                                padding: '5px 8px',
                                background: isShared ? '#eff6ff' : '#f8fafc',
                                color: isShared ? '#1d4ed8' : '#475569',
                                fontWeight: '800',
                                fontSize: '0.85rem',
                                borderRight: '1px solid #cbd5e1',
                                userSelect: 'none'
                              }}>
                                Loket
                              </span>
                              <input
                                type="number"
                                min="1"
                                max="999"
                                value={currentNum}
                                onChange={(e) => handleUpdateClinicCounterNumber(c.id, e.target.value)}
                                style={{
                                  width: '50px',
                                  padding: '5px 6px',
                                  border: 'none',
                                  outline: 'none',
                                  textAlign: 'center',
                                  fontWeight: '800',
                                  color: isShared ? '#1d4ed8' : '#15803d',
                                  fontSize: '0.95rem'
                                }}
                                title={`Nomor loket/ruangan untuk ${c.name} (Boleh sama jika 1 ruangan)`}
                              />
                            </div>

                            {isShared && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <span 
                                  style={{ 
                                    fontSize: '0.67rem', 
                                    fontWeight: '700', 
                                    color: '#1d4ed8', 
                                    background: '#eff6ff', 
                                    border: '1px solid #bfdbfe',
                                    padding: '1px 6px', 
                                    borderRadius: '4px',
                                    whiteSpace: 'nowrap'
                                  }}
                                  title={`1 Ruangan dengan: ${sharedClinics.map(s => s.name).join(', ')}`}
                                >
                                  🏢 1 Ruang ({sharedClinics.length + 1} Poli)
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {DAYS_LIST.map((day) => {
                          const isActiveDay = activeDaysArr.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => handleToggleClinicDay(c.id, day)}
                              style={{
                                padding: '2px 7px',
                                fontSize: '0.7rem',
                                borderRadius: '6px',
                                border: '1px solid',
                                cursor: 'pointer',
                                fontWeight: '800',
                                borderColor: isActiveDay ? '#15803d' : '#cbd5e1',
                                background: isActiveDay ? '#ecfdf5' : '#f8fafc',
                                color: isActiveDay ? '#166534' : '#94a3b8'
                              }}
                              title={`Klik untuk mengaktifkan/mematikan jadwal poli pada hari ${day}`}
                            >
                              {day.substr(0, 3)}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    <td>
                      <input
                        type="number"
                        value={c.quota}
                        onChange={(e) => handleUpdateClinicField(c.id, 'quota', parseInt(e.target.value) || 0)}
                        style={{ width: '75px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                      />
                    </td>

                    <td>
                      <button
                        onClick={() => handleToggleClinicActive(c.id)}
                        style={{ padding: '6px 12px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '700', background: c.active ? '#fef2f2' : '#ecfdf5', color: c.active ? '#b91c1c' : '#047857' }}
                      >
                        {c.active ? 'Tutup' : 'Buka'}
                      </button>
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteClinic(c.id)}
                        style={{
                          background: '#fee2e2',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          padding: '5px 10px',
                          cursor: 'pointer',
                          color: '#dc2626',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.78rem',
                          fontWeight: '700'
                        }}
                        title="Hapus Poliklinik"
                      >
                        <Trash2 size={13} /> Hapus
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      {/* TAB 3: TV DISPLAY MEDIA & RUNNING TEXT */}
      {activeTab === 'tv' && (
        <div className="admin-card">
          <div className="admin-card-header">
            <div>
              <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.25rem', fontWeight: '800' }}>Pengaturan Layar TV Display (PRC 01 & TEN 01)</h2>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>Kelola logo rumah sakit, daftar video promosi TV, dan pesan running text publik.</p>
            </div>
            <button className="btn-primary" style={{ padding: '0.75rem 1.5rem', fontSize: '0.95rem' }} onClick={handleSaveHospital}>
              <Check size={18} /> Simpan Pengaturan TV
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', marginTop: '1rem' }}>
            {/* 1. LOGO RUMAH SAKIT */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1.25rem', borderRadius: '14px' }}>
              <label style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.75rem' }}>
                <Image size={20} style={{ color: '#15803d' }} />
                <span>Logo Rumah Sakit / Instansi</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                <div style={{
                  width: '90px',
                  height: '90px',
                  borderRadius: '16px',
                  border: '2px dashed #cbd5e1',
                  background: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                }}>
                  {hospitalLogo ? (
                    <img src={hospitalLogo} alt="Logo RS" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                  ) : (
                    <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '0.75rem', fontWeight: '600' }}>
                      <Building2 size={24} style={{ display: 'block', margin: '0 auto 4px' }} />
                      Tanpa Logo
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <input
                      type="file"
                      id="hospital-logo-file"
                      accept="image/*"
                      onChange={handleLogoFileUpload}
                      style={{ display: 'none' }}
                    />
                    <label
                      htmlFor="hospital-logo-file"
                      className="btn-primary"
                      style={{ cursor: 'pointer', background: '#15803d', padding: '8px 16px', fontSize: '0.85rem' }}
                    >
                      <Upload size={16} /> Upload Logo Gambar
                    </label>

                    {hospitalLogo && (
                      <button
                        className="btn-danger"
                        style={{ padding: '8px 14px', fontSize: '0.85rem' }}
                        onClick={() => {
                          setHospitalLogo('');
                          showToast('Logo dihapus.');
                        }}
                      >
                        <Trash2 size={16} /> Hapus Logo
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Format file disarankan: PNG, JPG, atau WebP (Latar transparan disukai). Ukuran maks 10MB.
                  </div>
                </div>
              </div>
            </div>

            {/* 2. IDENTITAS NAMA & TAGLINE */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
              <div>
                <label style={{ fontWeight: '700', fontSize: '0.9rem', color: '#334155', display: 'block', marginBottom: '4px' }}>Nama Rumah Sakit</label>
                <input
                  type="text"
                  value={hospitalForm.name || ''}
                  onChange={(e) => setHospitalForm({ ...hospitalForm, name: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', fontWeight: '600' }}
                  placeholder="Contoh: RSUD Harapan Sehat"
                />
              </div>

              <div>
                <label style={{ fontWeight: '700', fontSize: '0.9rem', color: '#334155', display: 'block', marginBottom: '4px' }}>Tagline / Slogan Subtitle</label>
                <input
                  type="text"
                  value={hospitalForm.tagline || ''}
                  onChange={(e) => setHospitalForm({ ...hospitalForm, tagline: e.target.value })}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem' }}
                  placeholder="Contoh: Layanan Kesehatan Cerdas & Empati"
                />
              </div>
            </div>

            {/* 3. MEDIA VIDEO PROMOSI TV (UPLOAD & UNLIMITED PLAYLIST) */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1.25rem', borderRadius: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <label style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Film size={20} style={{ color: '#15803d' }} />
                    <span>Daftar Video Promosi TV Display (Playlist Auto-Loop)</span>
                  </label>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                    Video diputar berurutan (*looping*) di layar kanan TV. Anda dapat mengunggah file video lokal (.mp4, .webm) tanpa batas!
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="file"
                    id="video-files-input"
                    accept="video/mp4,video/webm,video/ogg"
                    multiple
                    onChange={handleVideoFileUpload}
                    style={{ display: 'none' }}
                  />
                  <label
                    htmlFor="video-files-input"
                    className="btn-primary"
                    style={{
                      cursor: isUploadingVideo ? 'wait' : 'pointer',
                      background: isUploadingVideo ? '#166534' : '#15803d',
                      padding: '8px 16px',
                      fontSize: '0.85rem',
                      opacity: isUploadingVideo ? 0.8 : 1,
                      pointerEvents: isUploadingVideo ? 'none' : 'auto'
                    }}
                  >
                    <FileVideo size={16} /> {isUploadingVideo ? 'Mengunggah Video...' : 'Upload File Video (.mp4 / .webm)'}
                  </label>

                  <button
                    className="btn-primary"
                    style={{ background: '#0d9488', padding: '8px 16px', fontSize: '0.85rem' }}
                    onClick={handleOpenAddVideoModal}
                  >
                    <Plus size={16} /> Tambah Link URL Video (YouTube / TikTok / Instagram / GDrive / MP4)
                  </button>
                </div>
              </div>

              {/* Quick Duration Toolbar for Playlist */}
              {videoList.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                  {/* Baris 1: Atur Cepat Durasi */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    background: '#f8fafc',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '800', color: '#334155' }}>
                      <Clock size={15} color="#15803d" />
                      <span>Atur Cepat Durasi Playlist:</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosDuration(0)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: '#dcfce7',
                          color: '#15803d',
                          border: '1px solid #bbf7d0',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                        title="Putar semua video hingga selesai tanpa terpotong"
                      >
                        <RefreshCw size={12} /> Semua: Sampai Selesai
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosDuration(60)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: 'white',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                      >
                        Semua: 1 Menit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosDuration(120)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: 'white',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                      >
                        Semua: 2 Menit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosDuration(300)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: 'white',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                      >
                        Semua: 5 Menit
                      </button>
                    </div>
                  </div>

                  {/* Baris 2: Atur Cepat Volume (Solusi Tabrakan Suara Panggilan) */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                    background: '#f0fdf4',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #bbf7d0'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '800', color: '#166534' }}>
                      <Volume2 size={15} color="#16a34a" />
                      <span>Atur Cepat Volume Playlist:</span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosVolume(30)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: '#15803d',
                          color: 'white',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                        }}
                        title="Atur semua video ke 30% agar suara nomor antrean tetap jernih dan terdengar jelas"
                      >
                        <Sparkles size={12} /> Semua: 30% (Pelan - Rekomendasi Antrean)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosVolume(0)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: '#fee2e2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                        title="Bisukan semua suara video agar hanya suara nomor antrean yang bersuara di TV"
                      >
                        <VolumeX size={12} /> Semua: Bisu (0% / Mute)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosVolume(50)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: 'white',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                      >
                        Semua: 50% (Sedang)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetAllVideosVolume(100)}
                        style={{
                          fontSize: '0.73rem',
                          fontWeight: '700',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          background: 'white',
                          color: '#334155',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer'
                        }}
                      >
                        Semua: 100% (Penuh)
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Video Playlist Cards Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {videoList.length === 0 ? (
                  <div style={{ background: 'white', padding: '2rem', textAlign: 'center', borderRadius: '10px', color: '#94a3b8', border: '1px dashed #cbd5e1' }}>
                    Belum ada video promosi. Klik <strong>Upload File Video</strong> atau <strong>Tambah Link URL</strong> di atas.
                  </div>
                ) : (
                  videoList.map((vid, idx) => {
                    const parsed = parseVideoUrl(vid.url);
                    return (
                      <div key={vid.id || idx} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1rem',
                        background: 'white',
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        boxShadow: '0 2px 5px rgba(0,0,0,0.03)'
                      }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                            <button
                              type="button"
                              onClick={() => handleMoveVideo(idx, -1)}
                              disabled={idx === 0}
                              style={{
                                padding: '3px 5px',
                                borderRadius: '5px',
                                background: idx === 0 ? '#f1f5f9' : '#ecfdf5',
                                border: idx === 0 ? '1px solid #e2e8f0' : '1px solid #a7f3d0',
                                color: idx === 0 ? '#cbd5e1' : '#15803d',
                                cursor: idx === 0 ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                              title="Pindah urutan video ke atas (sebelumnya)"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveVideo(idx, 1)}
                              disabled={idx === videoList.length - 1}
                              style={{
                                padding: '3px 5px',
                                borderRadius: '5px',
                                background: idx === videoList.length - 1 ? '#f1f5f9' : '#ecfdf5',
                                border: idx === videoList.length - 1 ? '1px solid #e2e8f0' : '1px solid #a7f3d0',
                                color: idx === videoList.length - 1 ? '#cbd5e1' : '#15803d',
                                cursor: idx === videoList.length - 1 ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                              title="Pindah urutan video ke bawah (setelahnya)"
                            >
                              <ArrowDown size={13} />
                            </button>
                          </div>

                          <select
                            value={idx + 1}
                            onChange={(e) => handleJumpVideo(idx, parseInt(e.target.value) - 1)}
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: '800',
                              color: '#15803d',
                              background: '#f0fdf4',
                              border: '1px solid #bbf7d0',
                              borderRadius: '6px',
                              padding: '2px 4px',
                              cursor: 'pointer',
                              textAlign: 'center'
                            }}
                            title="Atur langsung posisi urutan video ini"
                          >
                            {videoList.map((_, i) => (
                              <option key={i} value={i + 1}>
                                #{i + 1}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div style={{
                          width: '80px',
                          height: '50px',
                          background: parsed.type === 'instagram' ? 'linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)' : '#0f172a',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          position: 'relative'
                        }}>
                          {vid.thumbnailUrl || parsed.thumbnailUrl ? (
                            <img src={vid.thumbnailUrl || parsed.thumbnailUrl} alt="Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : parsed.type === 'tiktok' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: '800' }}>
                              <Film size={20} color="#25f4ee" />
                              <span style={{ fontSize: '0.6rem', letterSpacing: '0.5px', marginTop: '2px', color: '#25f4ee' }}>TIKTOK</span>
                            </div>
                          ) : parsed.type === 'instagram' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.75rem', fontWeight: '800' }}>
                              <Video size={20} color="#f472b6" />
                              <span style={{ fontSize: '0.6rem', letterSpacing: '0.5px', marginTop: '2px', color: '#fbcfe8' }}>REELS</span>
                            </div>
                          ) : parsed.type === 'youtube' ? (
                            <img src={parsed.thumbnailUrl} alt="Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <video src={vid.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted />
                          )}
                          <div style={{
                            position: 'absolute',
                            bottom: '2px',
                            right: '2px',
                            background: parsed.type === 'youtube' ? '#dc2626' : parsed.type === 'tiktok' ? '#000000' : parsed.type === 'instagram' ? '#c13584' : parsed.type === 'gdrive' ? '#15803d' : '#0d9488',
                            color: 'white',
                            fontSize: '0.55rem',
                            fontWeight: '900',
                            padding: '1px 4px',
                            borderRadius: '3px',
                            border: parsed.type === 'tiktok' ? '1px solid #25f4ee' : 'none'
                          }}>
                            {parsed.type === 'youtube' ? 'YT' : parsed.type === 'tiktok' ? 'TIKTOK' : parsed.type === 'instagram' ? 'IG' : parsed.type === 'gdrive' ? 'DRIVE' : 'FILE'}
                          </div>
                        </div>

                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              type="text"
                              value={vid.title}
                              onChange={(e) => {
                                const newTitle = e.target.value;
                                setVideoList(videoList.map(v => v.id === vid.id ? { ...v, title: newTitle } : v));
                              }}
                              placeholder="Judul Video"
                              style={{ fontWeight: '700', fontSize: '0.9rem', padding: '4px 8px', borderRadius: '6px', border: '1px solid #e2e8f0', flex: 1 }}
                            />
                            <span style={{
                              fontSize: '0.7rem',
                              fontWeight: '800',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: parsed.type === 'youtube' ? '#fee2e2' : parsed.type === 'tiktok' ? '#000000' : parsed.type === 'instagram' ? '#fdf2f8' : parsed.type === 'gdrive' ? '#ecfdf5' : '#f1f5f9',
                              color: parsed.type === 'youtube' ? '#b91c1c' : parsed.type === 'tiktok' ? '#ffffff' : parsed.type === 'instagram' ? '#be185d' : parsed.type === 'gdrive' ? '#166534' : '#475569',
                              border: parsed.type === 'tiktok' ? '1px solid #334155' : parsed.type === 'instagram' ? '1px solid #fbcfe8' : 'none'
                            }}>
                              {parsed.type === 'youtube' ? 'YouTube' : parsed.type === 'tiktok' ? 'TikTok' : parsed.type === 'instagram' ? 'Instagram' : parsed.type === 'gdrive' ? 'Google Drive' : 'File MP4'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ fontSize: '0.75rem', color: '#64748b', wordBreak: 'break-all', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '320px' }}>
                              Source: {vid.url.length > 70 ? `${vid.url.substr(0, 70)}...` : vid.url}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              {/* 1. Pengaturan Durasi Video */}
                              <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: (!vid.duration || vid.duration === 0) ? '#f0fdf4' : '#f8fafc',
                                padding: '4px 10px',
                                borderRadius: '8px',
                                border: (!vid.duration || vid.duration === 0) ? '1px solid #bbf7d0' : '1px solid #cbd5e1'
                              }}>
                                <Clock size={13} style={{ color: (!vid.duration || vid.duration === 0) ? '#16a34a' : '#15803d' }} />
                                <span style={{ fontSize: '0.72rem', fontWeight: '800', color: (!vid.duration || vid.duration === 0) ? '#15803d' : '#475569' }}>
                                  Durasi:
                                </span>
                                <select
                                  value={[0, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800].includes(vid.duration ?? 0) ? (vid.duration ?? 0) : 'custom'}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === 'custom') {
                                      const inputVal = prompt('Masukkan durasi video dalam satuan detik (contoh: 240 untuk 4 menit, atau 0 untuk sampai selesai):', vid.duration || 60);
                                      if (inputVal !== null) {
                                        const parsedD = parseInt(inputVal);
                                        if (!isNaN(parsedD) && parsedD >= 0) {
                                          setVideoList(videoList.map(v => v.id === vid.id ? { ...v, duration: parsedD } : v));
                                        }
                                      }
                                    } else {
                                      const d = parseInt(val);
                                      setVideoList(videoList.map(v => v.id === vid.id ? { ...v, duration: d } : v));
                                    }
                                  }}
                                  style={{
                                    fontSize: '0.73rem',
                                    fontWeight: '800',
                                    border: 'none',
                                    background: 'transparent',
                                    color: (!vid.duration || vid.duration === 0) ? '#15803d' : '#0f172a',
                                    cursor: 'pointer'
                                  }}
                                >
                                  <option value={0}>Putar Sampai Selesai (Otomatis)</option>
                                  <option value={15}>15 dtk</option>
                                  <option value={20}>20 dtk</option>
                                  <option value={30}>30 dtk</option>
                                  <option value={45}>45 dtk</option>
                                  <option value={60}>60 dtk (1 mnt)</option>
                                  <option value={90}>90 dtk (1.5 mnt)</option>
                                  <option value={120}>120 dtk (2 mnt)</option>
                                  <option value={180}>180 dtk (3 mnt)</option>
                                  <option value={300}>300 dtk (5 mnt)</option>
                                  <option value={600}>600 dtk (10 mnt)</option>
                                  <option value={900}>900 dtk (15 mnt)</option>
                                  <option value={1800}>1800 dtk (30 mnt)</option>
                                  <option value="custom">Kustom (Ketik Detik)...</option>
                                </select>
                                {![0, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800].includes(vid.duration ?? 0) && (
                                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#15803d', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>
                                    ({vid.duration}s)
                                  </span>
                                )}
                              </div>

                              {/* 2. Pengatur Volume Tiap Video (Solusi Tabrakan Suara Panggilan) */}
                              <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                background: (vid.volume === 0) ? '#fef2f2' : (vid.volume !== undefined && vid.volume <= 30) ? '#ecfdf5' : '#f8fafc',
                                padding: '4px 10px',
                                borderRadius: '8px',
                                border: (vid.volume === 0) ? '1px solid #fecaca' : (vid.volume !== undefined && vid.volume <= 30) ? '1px solid #a7f3d0' : '1px solid #cbd5e1'
                              }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentV = vid.volume !== undefined ? vid.volume : 100;
                                    const nextV = currentV === 0 ? 30 : 0;
                                    setVideoList(videoList.map(v => v.id === vid.id ? { ...v, volume: nextV } : v));
                                  }}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    padding: '0',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    color: (vid.volume === 0) ? '#dc2626' : (vid.volume !== undefined && vid.volume <= 30) ? '#16a34a' : '#0284c7'
                                  }}
                                  title={vid.volume === 0 ? 'Klik untuk aktifkan suara video (Unmute)' : 'Klik untuk bisukan video ini (Mute)'}
                                >
                                  {vid.volume === 0 ? (
                                    <VolumeX size={14} />
                                  ) : (vid.volume !== undefined && vid.volume <= 50) ? (
                                    <Volume1 size={14} />
                                  ) : (
                                    <Volume2 size={14} />
                                  )}
                                </button>
                                <span style={{ fontSize: '0.72rem', fontWeight: '800', color: (vid.volume === 0) ? '#dc2626' : (vid.volume !== undefined && vid.volume <= 30) ? '#15803d' : '#475569' }}>
                                  Volume:
                                </span>
                                <select
                                  value={[0, 15, 30, 50, 70, 80, 100].includes(vid.volume ?? 100) ? (vid.volume ?? 100) : 'custom'}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === 'custom') {
                                      const inputVal = prompt('Masukkan volume video dalam persentase (0 s/d 100%):', vid.volume !== undefined ? vid.volume : 100);
                                      if (inputVal !== null) {
                                        const parsedV = parseInt(inputVal);
                                        if (!isNaN(parsedV)) {
                                          const clamped = Math.max(0, Math.min(100, parsedV));
                                          setVideoList(videoList.map(v => v.id === vid.id ? { ...v, volume: clamped } : v));
                                        }
                                      }
                                    } else {
                                      const vNum = parseInt(val);
                                      setVideoList(videoList.map(v => v.id === vid.id ? { ...v, volume: vNum } : v));
                                    }
                                  }}
                                  style={{
                                    fontSize: '0.73rem',
                                    fontWeight: '800',
                                    border: 'none',
                                    background: 'transparent',
                                    color: (vid.volume === 0) ? '#dc2626' : (vid.volume !== undefined && vid.volume <= 30) ? '#15803d' : '#0f172a',
                                    cursor: 'pointer'
                                  }}
                                >
                                  <option value={100}>100% (Normal)</option>
                                  <option value={80}>80%</option>
                                  <option value={50}>50% (Sedang)</option>
                                  <option value={30}>30% (Pelan - Rekomendasi)</option>
                                  <option value={15}>15% (Sangat Pelan)</option>
                                  <option value={0}>0% (Bisu / Mute)</option>
                                  <option value="custom">Kustom (% Khusus)...</option>
                                </select>
                                {![0, 15, 30, 50, 70, 80, 100].includes(vid.volume ?? 100) && (
                                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#15803d', background: '#ecfdf5', padding: '1px 5px', borderRadius: '4px' }}>
                                    ({vid.volume}%)
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        <button
                          className="btn-danger"
                          style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                          onClick={() => handleDeleteVideo(vid.id)}
                        >
                          <Trash2 size={16} /> Hapus
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tips Suara & Rotasi TV Kiosk */}
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px 16px', borderRadius: '10px', marginTop: '1rem', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <Volume2 size={20} style={{ color: '#16a34a', flexShrink: 0, marginTop: '2px' }} />
                <div style={{ fontSize: '0.8rem', color: '#166534', lineHeight: 1.5 }}>
                  <strong>Tips Pemutaran & Suara Layar TV Otomatis:</strong> Browser membatasi pemutaran suara otomatis tanpa interaksi. Cukup klik tombol <em>"Suara TV: Aktif"</em> di layar TV. Untuk unit PC TV yang menyala otomatis tanpa mouse/operator, jalankan browser Google Chrome dengan flag: <code style={{ background: 'white', padding: '2px 6px', borderRadius: '4px', border: '1px solid #86efac', fontWeight: 'bold' }}>--autoplay-policy=no-user-gesture-required</code> agar suara dari semua link video dan suara panggilan antrean berbunyi otomatis 100%.
                </div>
              </div>
            </div>

            {/* 3B. KONFIGURASI UKURAN & TATA LETAK MEDIA PROMOSI TV (PATEN) */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1.25rem', borderRadius: '14px' }}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sliders size={20} style={{ color: '#15803d' }} />
                  <span>Ukuran & Tata Letak Media Promosi TV (Paten)</span>
                </label>
                <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                  Kunci ukuran, perbandingan proporsi layar, dan rasio tampilan video agar media promosi tampil paten tanpa terdistorsi/terpotong di layar monitor TV.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
                {/* 1. Proporsi Lebar Layar */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <MoveHorizontal size={16} /> Proporsi Lebar Layar (Antrean : Media Promosi)
                  </label>
                  <select
                    value={displaySettings.layoutRatio || '50-50'}
                    onChange={(e) => setDisplaySettings({ ...displaySettings, layoutRatio: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600', background: 'white' }}
                  >
                    <option value="50-50">50% Antrean : 50% Media Promosi (Seimbang / Default)</option>
                    <option value="60-40">60% Antrean : 40% Media Promosi (Fokus Antrean Lebih Luas)</option>
                    <option value="40-60">40% Antrean : 60% Media Promosi (Fokus Video Promosi Lebih Besar)</option>
                    <option value="70-30">70% Antrean : 30% Media Promosi (Antrean Sangat Dominan)</option>
                    <option value="fixed-480">Paten Lebar 480px (Ukuran Tetap Standar)</option>
                    <option value="fixed-580">Paten Lebar 580px (Ukuran Tetap Sedang)</option>
                    <option value="fixed-680">Paten Lebar 680px (Ukuran Tetap Lebar)</option>
                    <option value="fixed-780">Paten Lebar 780px (Ukuran Tetap Sangat Lebar)</option>
                  </select>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Menentukan perbandingan luas area video promosi vs nomor antrean poliklinik.
                  </div>
                </div>

                {/* 2. Kunci Aspek Rasio Video */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <Monitor size={16} /> Kunci Aspek Rasio Pemutar Video
                  </label>
                  <select
                    value={displaySettings.aspectRatio || '16-9'}
                    onChange={(e) => setDisplaySettings({ ...displaySettings, aspectRatio: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600', background: 'white' }}
                  >
                    <option value="16-9">16:9 Widescreen (Paten Standar TV HD / Bioskop)</option>
                    <option value="4-3">4:3 TV Standar</option>
                    <option value="full">Full Height (Menyesuaikan Tinggi Layar TV Penuh)</option>
                  </select>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Mengunci perbandingan lebar dan tinggi kotak pemutar video agar proporsional.
                  </div>
                </div>

                {/* 3. Kesesuaian Tampilan (Object Fit) */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <Sliders size={16} /> Mode Pas Tampilan Video (Object Fit)
                  </label>
                  <select
                    value={displaySettings.objectFit || 'contain'}
                    onChange={(e) => setDisplaySettings({ ...displaySettings, objectFit: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600', background: 'white' }}
                  >
                    <option value="contain">Paten Utuh (Seluruh isi video terlihat utuh tanpa terpotong / frame hitam rapi)</option>
                    <option value="cover">Penuh Bingkai (Mengisi seluruh kotak player / terpotong jika rasio beda)</option>
                  </select>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Rekomendasi "Paten Utuh" agar teks di dalam video promosi/YouTube tetap terbaca jelas.
                  </div>
                </div>

                {/* 4. Posisi Kolom Media Promosi */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>
                    ↔️ Posisi Kolom Media Promosi
                  </label>
                  <select
                    value={displaySettings.position || 'right'}
                    onChange={(e) => setDisplaySettings({ ...displaySettings, position: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600', background: 'white' }}
                  >
                    <option value="right">Kanan Layar (Antrean di Kiri, Video di Kanan - Standar)</option>
                    <option value="left">Kiri Layar (Video di Kiri, Antrean di Kanan)</option>
                  </select>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Tentukan apakah video berada di sebelah kanan atau sebelah kiri layar TV.
                  </div>
                </div>

                {/* 5. Ukuran Font Nama Poliklinik */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>
                    🔤 Ukuran Font Nama Poli (Katalog Bawah)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="range"
                      min="1.0"
                      max="1.8"
                      step="0.05"
                      value={displaySettings.clinicNameFontSize || '1.35'}
                      onChange={(e) => setDisplaySettings({ ...displaySettings, clinicNameFontSize: e.target.value })}
                      style={{ flex: 1, accentColor: '#16a34a' }}
                    />
                    <span style={{ fontSize: '0.9rem', fontWeight: '800', color: '#16a34a', minWidth: '55px', textAlign: 'right' }}>
                      {displaySettings.clinicNameFontSize || '1.35'} rem
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Atur besaran huruf judul poliklinik agar terbaca jelas dari kejauhan.
                  </div>
                </div>

                {/* 6. Ukuran Font Nomor Antrean */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>
                    🔢 Ukuran Font Nomor Antrean (Dipanggil & Terakhir Ambil)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="range"
                      min="1.8"
                      max="3.4"
                      step="0.1"
                      value={displaySettings.queueNumberFontSize || '2.7'}
                      onChange={(e) => setDisplaySettings({ ...displaySettings, queueNumberFontSize: e.target.value })}
                      style={{ flex: 1, accentColor: '#16a34a' }}
                    />
                    <span style={{ fontSize: '0.9rem', fontWeight: '800', color: '#16a34a', minWidth: '55px', textAlign: 'right' }}>
                      {displaySettings.queueNumberFontSize || '2.7'} rem
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Atur besaran angka nomor antrean (misal B-001, D-003) di setiap kartu poliklinik.
                  </div>
                </div>

                {/* 7. Ukuran Font Nomor Panggilan Aktif (D-001) */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>
                    📢 Ukuran Font Nomor Panggilan Aktif (Atas)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="range"
                      min="5.0"
                      max="11.0"
                      step="0.5"
                      value={displaySettings.activeCallNumberFontSize || '7.5'}
                      onChange={(e) => setDisplaySettings({ ...displaySettings, activeCallNumberFontSize: e.target.value })}
                      style={{ flex: 1, accentColor: '#16a34a' }}
                    />
                    <span style={{ fontSize: '0.9rem', fontWeight: '800', color: '#16a34a', minWidth: '55px', textAlign: 'right' }}>
                      {displaySettings.activeCallNumberFontSize || '7.5'} rem
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Atur ukuran teks nomor antrean besar yang sedang dipanggil saat ini (banner hijau atas).
                  </div>
                </div>

                {/* 8. Ukuran Font Loket & Poli Panggilan Aktif */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>
                    🏷️ Ukuran Font Loket / Poli Panggilan Aktif
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="range"
                      min="1.5"
                      max="3.5"
                      step="0.1"
                      value={displaySettings.activeCallDestFontSize || '2.25'}
                      onChange={(e) => setDisplaySettings({ ...displaySettings, activeCallDestFontSize: e.target.value })}
                      style={{ flex: 1, accentColor: '#16a34a' }}
                    />
                    <span style={{ fontSize: '0.9rem', fontWeight: '800', color: '#16a34a', minWidth: '55px', textAlign: 'right' }}>
                      {displaySettings.activeCallDestFontSize || '2.25'} rem
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Atur besaran teks nama loket & poliklinik tujuan di bawah nomor panggilan aktif.
                  </div>
                </div>
              </div>

              {/* Live Miniature Preview of the TV Screen */}
              <div style={{ marginTop: '1.25rem', padding: '1rem', background: '#0f172a', borderRadius: '12px', color: 'white' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Monitor size={15} /> Simulasi Tampilan TV (Live Preview Rasio):
                </div>
                <div style={{
                  height: '110px',
                  background: '#1e293b',
                  borderRadius: '8px',
                  border: '2px solid #334155',
                  padding: '8px',
                  display: 'flex',
                  gap: '8px'
                }}>
                  {displaySettings.position === 'left' ? (
                    <>
                      {/* Video Left */}
                      <div style={{
                        flex: displaySettings.layoutRatio === '60-40' ? '4' : displaySettings.layoutRatio === '40-60' ? '6' : displaySettings.layoutRatio === '70-30' ? '3' : '5',
                        background: 'linear-gradient(135deg, #15803d, #166534)',
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '4px',
                        border: '1px solid #eab308'
                      }}>
                        <Film size={20} color="#fef08a" />
                        <span style={{ fontSize: '0.75rem', fontWeight: '900', marginTop: '2px' }}>Media Promosi</span>
                        <span style={{ fontSize: '0.65rem', opacity: 0.85 }}>({displaySettings.aspectRatio || '16:9'} • {displaySettings.objectFit || 'contain'})</span>
                      </div>
                      {/* Antrean Right */}
                      <div style={{
                        flex: displaySettings.layoutRatio === '60-40' ? '6' : displaySettings.layoutRatio === '40-60' ? '4' : displaySettings.layoutRatio === '70-30' ? '7' : '5',
                        background: '#334155',
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '4px',
                        border: '1px dashed #64748b'
                      }}>
                        <Ticket size={20} color="#94a3b8" />
                        <span style={{ fontSize: '0.75rem', fontWeight: '900', marginTop: '2px' }}>Panggilan & Daftar Poli</span>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Antrean Left */}
                      <div style={{
                        flex: displaySettings.layoutRatio === '60-40' ? '6' : displaySettings.layoutRatio === '40-60' ? '4' : displaySettings.layoutRatio === '70-30' ? '7' : '5',
                        background: '#334155',
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '4px',
                        border: '1px dashed #64748b'
                      }}>
                        <Ticket size={20} color="#94a3b8" />
                        <span style={{ fontSize: '0.75rem', fontWeight: '900', marginTop: '2px' }}>Panggilan & Daftar Poli</span>
                      </div>
                      {/* Video Right */}
                      <div style={{
                        flex: displaySettings.layoutRatio === '60-40' ? '4' : displaySettings.layoutRatio === '40-60' ? '6' : displaySettings.layoutRatio === '70-30' ? '3' : '5',
                        background: 'linear-gradient(135deg, #15803d, #166534)',
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '4px',
                        border: '1px solid #eab308'
                      }}>
                        <Film size={20} color="#fef08a" />
                        <span style={{ fontSize: '0.75rem', fontWeight: '900', marginTop: '2px' }}>Media Promosi</span>
                        <span style={{ fontSize: '0.65rem', opacity: 0.85 }}>({displaySettings.aspectRatio || '16:9'} • {displaySettings.objectFit || 'contain'})</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* 3C. PENGATURAN FORMAT SUARA PANGGILAN ANTREAN (AUDIO TTS) */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1.25rem', borderRadius: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <label style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Megaphone size={20} style={{ color: '#15803d' }} />
                    <span>Format Suara Panggilan Antrean (Audio TTS)</span>
                  </label>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                    Atur bagaimana suara mesin panggilan menyebutkan tujuan pasien saat tombol panggil ditekan oleh petugas.
                  </p>
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  style={{ background: '#0284c7', padding: '8px 16px', fontSize: '0.85rem' }}
                  onClick={() => {
                    ttsEngine.previewCall(
                      displaySettings.voiceCallFormat || 'counter_only',
                      { ticketNumber: 'A-012', clinicName: 'Poli Penyakit Dalam' },
                      'Loket 1'
                    );
                  }}
                  title="Klik untuk mendengarkan simulasi pengucapan suara panggilan"
                >
                  <Volume2 size={16} /> Uji Coba Suara
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                {[
                  {
                    id: 'counter_only',
                    title: 'Nomor & Loket Saja (Default)',
                    desc: 'Menyebutkan nomor antrean lalu tujuan loket.',
                    example: '"Nomor antrean A, nol, satu, dua, ke Loket 1"'
                  },
                  {
                    id: 'clinic_only',
                    title: 'Nomor & Nama Poli Saja',
                    desc: 'Menyebutkan nomor antrean lalu nama poliklinik tujuan.',
                    example: '"Nomor antrean A, nol, satu, dua, ke Poli Penyakit Dalam"'
                  },
                  {
                    id: 'counter_and_clinic',
                    title: 'Nomor, Loket & Nama Poli',
                    desc: 'Menyebutkan nomor antrean, loket, diikuti nama poliklinik.',
                    example: '"Nomor antrean A, nol, satu, dua, ke Loket 1, Poli Penyakit Dalam"'
                  },
                  {
                    id: 'clinic_and_counter',
                    title: 'Nomor, Nama Poli & Loket',
                    desc: 'Menyebutkan nomor antrean, nama poli, diikuti loket.',
                    example: '"Nomor antrean A, nol, satu, dua, ke Poli Penyakit Dalam, Loket 1"'
                  }
                ].map((opt) => {
                  const isSelected = (displaySettings.voiceCallFormat || 'counter_only') === opt.id;
                  return (
                    <div
                      key={opt.id}
                      onClick={() => setDisplaySettings({ ...displaySettings, voiceCallFormat: opt.id })}
                      style={{
                        padding: '1rem',
                        borderRadius: '12px',
                        border: isSelected ? '2px solid #15803d' : '1px solid #cbd5e1',
                        background: isSelected ? '#f0fdf4' : 'white',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        boxShadow: isSelected ? '0 4px 12px rgba(21, 128, 61, 0.12)' : 'none'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span style={{ fontWeight: '800', fontSize: '0.9rem', color: isSelected ? '#15803d' : '#1e293b' }}>
                          {opt.title}
                        </span>
                        <input
                          type="radio"
                          name="voiceCallFormat"
                          checked={isSelected}
                          onChange={() => setDisplaySettings({ ...displaySettings, voiceCallFormat: opt.id })}
                          style={{ accentColor: '#15803d', cursor: 'pointer' }}
                        />
                      </div>
                      <p style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '8px', lineHeight: 1.4 }}>
                        {opt.desc}
                      </p>
                      <div style={{
                        fontSize: '0.75rem',
                        fontWeight: '600',
                        color: isSelected ? '#166534' : '#475569',
                        background: isSelected ? '#dcfce7' : '#f1f5f9',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        fontStyle: 'italic'
                      }}>
                        🔊 {opt.example}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. KARTU INFORMASI TV FALLBACK (KARTU EDUKASI / PENGGANTI VIDEO CRASH) */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1.25rem', borderRadius: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <label style={{ fontWeight: '800', fontSize: '0.95rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={20} style={{ color: '#15803d' }} />
                    <span>Kartu Tampilan Informasi TV (Tampil Otomatis Jika Video Crash / Tanpa Video)</span>
                  </label>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                    Informasi ini berupa kartu slider edukasi & alur antrean yang akan ditampilkan di layar TV sebelah kanan saat video tidak tersedia / error.
                  </p>
                </div>

                <button
                  className="btn-primary"
                  style={{ background: '#0d9488', padding: '8px 16px', fontSize: '0.85rem' }}
                  onClick={handleAddInfoSlide}
                >
                  <Plus size={16} /> Tambah Slide Kartu Baru
                </button>
              </div>

              {/* Info Slides List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {infoSlideList.map((slide, idx) => (
                  <div key={slide.id || idx} style={{
                    background: 'white',
                    border: '1px solid #cbd5e1',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '8px' }}>
                      <span style={{ fontWeight: '800', fontSize: '0.85rem', color: '#15803d', background: '#ecfdf5', padding: '2px 10px', borderRadius: '8px' }}>
                        SLIDE KARTU #{idx + 1}
                      </span>
                      <button
                        className="btn-danger"
                        style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        onClick={() => handleDeleteInfoSlide(slide.id)}
                      >
                        <Trash2 size={14} /> Hapus Slide
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '80px 180px 1fr', gap: '10px' }}>
                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>Icon Kartu</label>
                        <select
                          value={slide.icon || 'hospital'}
                          onChange={(e) => handleUpdateInfoSlideField(slide.id, 'icon', e.target.value)}
                          style={{ width: '100%', padding: '6px', fontSize: '0.8rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: '700' }}
                        >
                          <option value="hospital">RS (Poli)</option>
                          <option value="ticket">Tiket</option>
                          <option value="bulb">Edukasi</option>
                          <option value="announcement">Pengumuman</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>Tag Kategori</label>
                        <input
                          type="text"
                          value={slide.tag || ''}
                          onChange={(e) => handleUpdateInfoSlideField(slide.id, 'tag', e.target.value)}
                          style={{ width: '100%', padding: '6px 10px', fontWeight: '700', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                          placeholder="e.g. INFORMASI LAYANAN"
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>Judul Utama Slide</label>
                        <input
                          type="text"
                          value={slide.title || ''}
                          onChange={(e) => handleUpdateInfoSlideField(slide.id, 'title', e.target.value)}
                          style={{ width: '100%', padding: '6px 10px', fontWeight: '800', fontSize: '0.9rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                          placeholder="e.g. RSUD HARAPAN SEHAT"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>Subtitle / Slogan</label>
                        <input
                          type="text"
                          value={slide.subtitle || ''}
                          onChange={(e) => handleUpdateInfoSlideField(slide.id, 'subtitle', e.target.value)}
                          style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                          placeholder="e.g. Melayani Sepenuh Hati"
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#64748b' }}>Deskripsi Penjelasan</label>
                        <input
                          type="text"
                          value={slide.description || slide.desc || ''}
                          onChange={(e) => handleUpdateInfoSlideField(slide.id, 'description', e.target.value)}
                          style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                          placeholder="Tulis penjelasan lengkap informasi..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. RUNNING TEXT LAYAR BAWAH */}
            <div>
              <label style={{ fontWeight: '700', fontSize: '0.9rem', color: '#334155', display: 'block', marginBottom: '4px' }}>Running Text Layar Bawah TV</label>
              <textarea
                rows="3"
                value={runningText}
                onChange={(e) => setRunningText(e.target.value)}
                style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', lineHeight: '1.5' }}
                placeholder="Masukkan teks pengumuman running text..."
              />
            </div>

            {/* Bottom Save Action */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button className="btn-primary" style={{ padding: '0.85rem 2rem', fontSize: '1rem' }} onClick={handleSaveHospital}>
                <Check size={18} /> Simpan Pengaturan TV
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRINT & TICKET LAYOUT SETTINGS */}
      {activeTab === 'print' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '2rem', alignItems: 'start' }}>
          {/* Left Column: Form Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="admin-card">
              <div className="admin-card-header" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Printer size={20} color="#15803d" /> Pengaturan Format Struk Thermal
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  Sesuaikan ukuran kertas, ukuran font, logo, dan konten struk yang dicetak di Kiosk antrean.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* 1. Paper Width */}
                <div>
                  <label style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1e293b', display: 'block', marginBottom: '8px' }}>
                    1. Ukuran Kertas Thermal Printer
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setPrintSettings({ ...printSettings, paperWidth: '58mm' })}
                      style={{
                        padding: '1rem',
                        borderRadius: '12px',
                        border: printSettings.paperWidth === '58mm' ? '2px solid #15803d' : '1px solid #cbd5e1',
                        background: printSettings.paperWidth === '58mm' ? '#ecfdf5' : '#f8fafc',
                        color: printSettings.paperWidth === '58mm' ? '#166534' : '#475569',
                        fontWeight: '800',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <div style={{ fontSize: '1.05rem', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}><Printer size={16} /> 58 mm</div>
                      <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>Printer Kasir / Thermal Standar</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPrintSettings({ ...printSettings, paperWidth: '80mm' })}
                      style={{
                        padding: '1rem',
                        borderRadius: '12px',
                        border: printSettings.paperWidth === '80mm' ? '2px solid #15803d' : '1px solid #cbd5e1',
                        background: printSettings.paperWidth === '80mm' ? '#ecfdf5' : '#f8fafc',
                        color: printSettings.paperWidth === '80mm' ? '#166534' : '#475569',
                        fontWeight: '800',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <div style={{ fontSize: '1.05rem', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}><Printer size={16} /> 80 mm</div>
                      <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>Printer Thermal Lebar / POS Besar</div>
                    </button>
                  </div>
                </div>

                {/* 2. Font Size */}
                <div>
                  <label style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1e293b', display: 'block', marginBottom: '8px' }}>
                    2. Skala Ukuran Teks (Font Size)
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                    {[
                      { id: 'small', label: 'Kecil', desc: 'Hemat kertas' },
                      { id: 'medium', label: 'Sedang', desc: 'Standar' },
                      { id: 'large', label: 'Besar', desc: 'Sangat jelas' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPrintSettings({ ...printSettings, fontSize: f.id })}
                        style={{
                          padding: '0.75rem 0.5rem',
                          borderRadius: '10px',
                          border: printSettings.fontSize === f.id ? '2px solid #15803d' : '1px solid #cbd5e1',
                          background: printSettings.fontSize === f.id ? '#ecfdf5' : '#f8fafc',
                          color: printSettings.fontSize === f.id ? '#166534' : '#475569',
                          fontWeight: '800',
                          cursor: 'pointer',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontSize: '0.95rem' }}>{f.label}</div>
                        <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{f.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2b. Mode Cetak Multi-Komputer (Bebas per Komputer) */}
                <div style={{
                  background: '#f8fafc',
                  padding: '1.1rem 1.25rem',
                  borderRadius: '14px',
                  border: '1.5px solid #86efac',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.05)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Monitor size={18} style={{ color: '#16a34a' }} />
                      <label style={{ fontSize: '0.95rem', fontWeight: '800', color: '#1e293b', margin: 0 }}>
                        Mode Cetak: Bebas per Komputer (Multi-Komputer)
                      </label>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#047857', background: '#ecfdf5', padding: '3px 10px', borderRadius: '20px', fontWeight: '800', border: '1px solid #a7f3d0' }}>
                      ✓ Aktif Otomatis
                    </span>
                  </div>

                  <p style={{ fontSize: '0.82rem', color: '#475569', margin: '0 0 12px 0', lineHeight: 1.45 }}>
                    Sistem sudah diatur dalam mode <strong>Multi-Komputer</strong>. Pusat tidak membatasi lembar cetak, sehingga <strong>Komputer A bisa mencetak 1 lembar</strong> dan <strong>Komputer B bisa mencetak 2 rangkap</strong> secara mandiri.
                  </p>

                  {/* Panduan Setting Komputer A & B */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
                    {/* Komputer A: 1 Lembar */}
                    <div style={{ background: '#ffffff', padding: '12px 14px', borderRadius: '10px', border: '1px solid #bfdbfe' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '800', color: '#1d4ed8', fontSize: '0.88rem', marginBottom: '6px' }}>
                        <Printer size={15} /> Komputer A (Cetak 1 Lembar):
                      </div>
                      <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '0.77rem', color: '#334155', lineHeight: 1.5 }}>
                        <li>Buka layar Kiosk di <strong>Komputer A</strong>.</li>
                        <li>Klik tombol di header atas hingga menjadi: <strong style={{ color: '#1d4ed8' }}>[ PC Ini: 1 Lembar ]</strong>.</li>
                        <li><em>Atau</em>: Klik 2x <code>atur-ke-1copy.bat</code> di folder Print Bridge.</li>
                      </ol>
                    </div>

                    {/* Komputer B: 2 Rangkap */}
                    <div style={{ background: '#ffffff', padding: '12px 14px', borderRadius: '10px', border: '1px solid #bbf7d0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '800', color: '#15803d', fontSize: '0.88rem', marginBottom: '6px' }}>
                        <Printer size={15} /> Komputer B (Cetak 2 Rangkap):
                      </div>
                      <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '0.77rem', color: '#334155', lineHeight: 1.5 }}>
                        <li>Buka layar Kiosk di <strong>Komputer B</strong>.</li>
                        <li>Klik tombol di header atas hingga menjadi: <strong style={{ color: '#15803d' }}>[ PC Ini: 2 Rangkap ]</strong>.</li>
                        <li><em>Atau</em>: Klik 2x <code>atur-ke-2copy.bat</code> di folder Print Bridge.</li>
                      </ol>
                    </div>
                  </div>
                </div>

                {/* 3. Logo Settings */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={printSettings.showLogo}
                        onChange={(e) => setPrintSettings({ ...printSettings, showLogo: e.target.checked })}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <span>Tampilkan Logo Rumah Sakit pada Struk</span>
                    </label>

                    {hospitalLogo ? (
                      <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: '700', background: '#ecfdf5', padding: '2px 8px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={13} /> Logo Terpasang
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: '700', background: '#fffbeb', padding: '2px 8px', borderRadius: '8px' }}>
                        Logo Belum Diupload
                      </span>
                    )}
                  </div>

                  {printSettings.showLogo && (
                    <div style={{ marginTop: '0.75rem', paddingLeft: '26px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                        <span>Tinggi Logo Struk:</span>
                        <span style={{ color: '#15803d' }}>{printSettings.logoHeight || 60} px</span>
                      </div>
                      <input
                        type="range"
                        min="35"
                        max="110"
                        step="5"
                        value={printSettings.logoHeight || 60}
                        onChange={(e) => setPrintSettings({ ...printSettings, logoHeight: parseInt(e.target.value) })}
                        style={{ width: '100%', cursor: 'pointer' }}
                      />
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                        Tip: Jika ingin mengganti logo rumah sakit, upload pada tab <strong>Pengaturan Display TV</strong>.
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Subtitle / Header Text */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Sub-Judul Struk (Di bawah nama RS)
                  </label>
                  <input
                    type="text"
                    value={printSettings.headerSubtitle}
                    onChange={(e) => setPrintSettings({ ...printSettings, headerSubtitle: e.target.value })}
                    placeholder="Contoh: Sistem Antrean Poliklinik Terpadu"
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                {/* 5. Alamat & Kontak Rumah Sakit pada Struk */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={printSettings.showAddress}
                        onChange={(e) => setPrintSettings({ ...printSettings, showAddress: e.target.checked })}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={16} color="#15803d" /> Tampilkan Alamat & Kontak pada Struk
                      </span>
                    </label>
                  </div>

                  {printSettings.showAddress && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: '700', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <MapPin size={14} color="#64748b" /> Alamat Rumah Sakit / Faskes (Baris 1)
                        </label>
                        <input
                          type="text"
                          value={printSettings.hospitalAddress || ''}
                          onChange={(e) => setPrintSettings({ ...printSettings, hospitalAddress: e.target.value })}
                          placeholder="Contoh: Jl. Raya Sukowati No. 123, Sragen"
                          style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: '700', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <Phone size={14} color="#64748b" /> Kontak / No. Telepon / WhatsApp (Baris 2)
                        </label>
                        <input
                          type="text"
                          value={printSettings.hospitalPhone || ''}
                          onChange={(e) => setPrintSettings({ ...printSettings, hospitalPhone: e.target.value })}
                          placeholder="Contoh: Telp: (0271) 891000 | WA: 0812-3456-7890"
                          style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 6. Tampilkan Tanggal & Jam */}
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: '700', color: '#334155', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={printSettings.showDateTime}
                      onChange={(e) => setPrintSettings({ ...printSettings, showDateTime: e.target.checked })}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                    <span>Tampilkan Tanggal & Jam Pembuatan Tiket</span>
                  </label>
                </div>

                {/* 7. QR Code Struk (Pengganti Barcode) */}
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <label style={{ fontSize: '0.9rem', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={printSettings.showQrCode}
                        onChange={(e) => setPrintSettings({ ...printSettings, showQrCode: e.target.checked })}
                        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <QrCode size={16} color="#15803d" /> Tampilkan QR Code pada Struk Tiket (Pengganti Barcode)
                      </span>
                    </label>

                    {printSettings.qrCodeImage ? (
                      <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: '700', background: '#ecfdf5', padding: '2px 8px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={13} /> Gambar QR Terpasang
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600', background: '#f1f5f9', padding: '2px 8px', borderRadius: '8px' }}>
                        QR Standar (Belum Upload)
                      </span>
                    )}
                  </div>

                  {printSettings.showQrCode && (
                    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {/* Upload Box */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        background: 'white',
                        padding: '12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1'
                      }}>
                        <div style={{
                          width: '70px',
                          height: '70px',
                          borderRadius: '8px',
                          background: '#f8fafc',
                          border: '1px dashed #94a3b8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          flexShrink: 0
                        }}>
                          {printSettings.qrCodeImage ? (
                            <img
                              src={printSettings.qrCodeImage}
                              alt="QR Code Struk"
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <QrCode size={36} color="#94a3b8" />
                          )}
                        </div>

                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: '700', color: '#1e293b' }}>
                            Upload Gambar QR Code
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#64748b', lineHeight: 1.3 }}>
                            Unggah file gambar QR Code (format .png, .jpg, .webp). Cocok untuk QR Pendaftaran Online, QR Survei Kepuasan, atau link Website RS.
                          </div>

                          <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
                            <input
                              type="file"
                              id="qrcode-file-input"
                              accept="image/*"
                              onChange={handleQrCodeFileUpload}
                              style={{ display: 'none' }}
                            />
                            <label
                              htmlFor="qrcode-file-input"
                              className="btn-primary"
                              style={{ padding: '5px 12px', fontSize: '0.78rem', cursor: 'pointer', borderRadius: '6px' }}
                            >
                              <Upload size={13} /> {printSettings.qrCodeImage ? 'Ganti QR Code' : 'Pilih File QR Code'}
                            </label>

                            {printSettings.qrCodeImage && (
                              <button
                                type="button"
                                onClick={handleRemoveQrCode}
                                style={{
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  fontSize: '0.78rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Trash2 size={13} /> Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Slider Ukuran QR Code */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                          <span>Ukuran QR Code pada Struk:</span>
                          <span style={{ color: '#15803d', fontWeight: '800' }}>{printSettings.qrCodeSize || 75} px</span>
                        </div>
                        <input
                          type="range"
                          min="40"
                          max="120"
                          step="5"
                          value={printSettings.qrCodeSize || 75}
                          onChange={(e) => setPrintSettings({ ...printSettings, qrCodeSize: parseInt(e.target.value) })}
                          style={{ width: '100%', cursor: 'pointer' }}
                        />
                      </div>

                      {/* Label Teks di Bawah QR Code */}
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: '700', color: '#475569', display: 'block', marginBottom: '4px' }}>
                          Label Teks di Bawah QR Code (Opsional)
                        </label>
                        <input
                          type="text"
                          value={printSettings.qrCodeLabel || ''}
                          onChange={(e) => setPrintSettings({ ...printSettings, qrCodeLabel: e.target.value })}
                          placeholder="Contoh: Scan QR untuk Pendaftaran Online / Info RS"
                          style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 6. Footer Notes */}
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Pesan Catatan Kaki (Footer Struk)
                  </label>
                  <textarea
                    rows={3}
                    value={printSettings.footerText}
                    onChange={(e) => setPrintSettings({ ...printSettings, footerText: e.target.value })}
                    placeholder="Contoh: * Harap simpan tiket ini hingga dipanggil *"
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'monospace' }}
                  />
                </div>

                {/* 7. Kiosk Behavior & Silent Printing Guide */}
                <div style={{ background: '#f0fdf4', padding: '1.25rem', borderRadius: '12px', border: '1px solid #bbf7d0' }}>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: '800', color: '#166534', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Settings size={16} /> Perilaku Mesin Kiosk & Silent Printing
                  </h4>
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: '700', color: '#14532d', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={printSettings.quickPrint}
                        onChange={(e) => setPrintSettings({ ...printSettings, quickPrint: e.target.checked })}
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Zap size={14} color="#15803d" /> Mode Cetak Cepat 1-Klik (Langsung cetak tiket tanpa formulir nama pasien)</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: '700', color: '#14532d', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={printSettings.autoPrint}
                        onChange={(e) => setPrintSettings({ ...printSettings, autoPrint: e.target.checked })}
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Printer size={14} color="#15803d" /> Cetak Otomatis (Langsung memicu cetak printer saat tombol ditekan)</span>
                    </label>

                    {/* Silent Printing Instruction Box */}
                    <div style={{ background: '#ffffff', border: '1px solid #86efac', borderRadius: '10px', padding: '12px', marginTop: '6px' }}>
                      <div style={{ fontWeight: '800', color: '#15803d', fontSize: '0.85rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Lightbulb size={16} color="#15803d" /> Cara Mengaktifkan Silent Printing (Cetak Langsung Tanpa Dialog Pop-up):
                      </div>
                      <p style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.5, margin: '0 0 6px 0' }}>
                        Agar browser <strong>langsung mengeluarkan kertas struk ke printer thermal</strong> tanpa menampilkan dialog pop-up konfirmasi:
                      </p>
                      <div style={{ fontSize: '0.78rem', background: '#f8fafc', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontFamily: 'monospace', color: '#0f172a', lineHeight: 1.5 }}>
                        <strong>Linux (Komputer ini):</strong> Jalankan <code>./start-kiosk.sh</code><br />
                        <strong>Windows (PC Kiosk lain):</strong> Jalankan <code>start-kiosk.bat</code>
                      </div>

                      <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1' }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: '800', color: '#0369a1', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Zap size={14} color="#0284c7" /> Solusi Direct Print Agent (100% Bebas Dialog Browser):
                        </div>
                        <p style={{ fontSize: '0.78rem', color: '#475569', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                          Jalankan di PC Windows tempat printer terhubung. Cukup klik 2x <strong>pasang-autostart-background.bat</strong> agar otomatis aktif di latar belakang (background) setiap kali komputer menyala!
                        </p>
                        <a
                          href="/api/download-print-bridge"
                          download="windows-print-bridge.zip"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: '#15803d',
                            color: 'white',
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            textDecoration: 'none',
                            boxShadow: '0 2px 6px rgba(21, 128, 61, 0.25)'
                          }}
                        >
                          <Download size={14} /> Unduh Windows Print Bridge (.zip)
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Buttons Actions */}
                <div style={{ display: 'flex', gap: '12px', marginTop: '0.5rem' }}>
                  <button
                    className="btn-primary"
                    style={{ flex: 1, padding: '0.9rem', fontSize: '1rem', fontWeight: '800' }}
                    onClick={handleSavePrintSettings}
                  >
                    <Check size={18} /> Simpan Pengaturan Cetak
                  </button>

                  <button
                    type="button"
                    onClick={() => setTestPrintModal(true)}
                    style={{
                      padding: '0.9rem 1.5rem',
                      background: '#0f172a',
                      color: 'white',
                      border: 'none',
                      borderRadius: '12px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <Printer size={18} /> Uji Cetak Sampel
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Interactive Thermal Receipt Preview */}
          <div style={{ position: 'sticky', top: '1rem' }}>
            <div style={{ background: '#f1f5f9', padding: '1.5rem', borderRadius: '20px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#e2e8f0', color: '#334155', padding: '4px 12px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: '800', marginBottom: '1rem' }}>
                <Sliders size={14} /> SIMULASI PRATINJAU STRUK ({printSettings.paperWidth})
              </div>

              {/* Thermal Paper Simulation */}
              <div
                className={`thermal-ticket ${printSettings.paperWidth === '80mm' ? 'thermal-80mm' : 'thermal-58mm'} font-${printSettings.fontSize || 'medium'}`}
                style={{ margin: '0 auto', boxShadow: '0 20px 30px rgba(0,0,0,0.15)' }}
              >
                {/* Logo */}
                {printSettings.showLogo && hospitalLogo && (
                  <div style={{ marginBottom: '8px', display: 'flex', justifyContent: 'center' }}>
                    <img
                      src={hospitalLogo}
                      alt="Logo RS"
                      style={{
                        maxHeight: `${printSettings.logoHeight || 60}px`,
                        maxWidth: '85%',
                        objectFit: 'contain',
                        filter: 'grayscale(100%) contrast(140%)'
                      }}
                    />
                  </div>
                )}

                {/* Header */}
                <div className="thermal-header">
                  <h4>{hospitalForm.name || 'RUMAH SAKIT'}</h4>
                  {printSettings.headerSubtitle && (
                    <p style={{ fontSize: '0.75em', color: '#475569', margin: '3px 0 0 0' }}>
                      {printSettings.headerSubtitle}
                    </p>
                  )}
                  {printSettings.showAddress && (printSettings.hospitalAddress || printSettings.hospitalPhone) && (
                    <div style={{ fontSize: '0.68em', color: '#334155', margin: '3px 0 0 0', lineHeight: 1.3 }}>
                      {printSettings.hospitalAddress && <div>{printSettings.hospitalAddress}</div>}
                      {printSettings.hospitalPhone && <div>Telp/WA: {printSettings.hospitalPhone}</div>}
                    </div>
                  )}
                  <div style={{ borderBottom: '1px dashed #000', margin: '0.5rem 0' }}></div>
                </div>

                {/* Body */}
                <div style={{ margin: '0.4rem 0' }}>
                  <p style={{ fontSize: '0.9em', fontWeight: 'bold', textTransform: 'uppercase', margin: 0 }}>
                    POLIKLINIK UMUM
                  </p>
                  <div className="thermal-num">A-007</div>
                  <p style={{ fontSize: '0.8em', color: '#334155', margin: 0 }}>
                    Urutan Ke-<strong>7</strong>
                  </p>
                </div>

                <div style={{ borderBottom: '1px dashed #000', margin: '0.5rem 0' }}></div>

                  {printSettings.showDateTime && (
                    <div style={{ fontSize: '0.78em', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div>Tanggal : {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</div>
                      <div>Pukul   : {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</div>
                    </div>
                  )}

                {/* QR Code & Footer */}
                <div style={{ margin: '0.75rem 0 0.25rem 0' }}>
                  {printSettings.showQrCode && (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '0 auto 8px auto' }}>
                      {printSettings.qrCodeImage ? (
                        <img
                          src={printSettings.qrCodeImage}
                          alt="QR Code"
                          style={{
                            width: `${printSettings.qrCodeSize || 75}px`,
                            height: `${printSettings.qrCodeSize || 75}px`,
                            objectFit: 'contain',
                            filter: 'contrast(150%)'
                          }}
                        />
                      ) : (
                        <div style={{
                          width: `${printSettings.qrCodeSize || 75}px`,
                          height: `${printSettings.qrCodeSize || 75}px`,
                          border: '1px dashed #475569',
                          borderRadius: '6px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '2px',
                          color: '#64748b',
                          background: '#f8fafc'
                        }}>
                          <QrCode size={Math.min(32, Math.max(16, (printSettings.qrCodeSize || 75) * 0.45))} />
                          <span style={{ fontSize: '9px', fontWeight: 'bold' }}>QR Code</span>
                        </div>
                      )}
                      {printSettings.qrCodeLabel && (
                        <div style={{ fontSize: '0.68em', color: '#334155', fontWeight: '600', marginTop: '4px', textAlign: 'center' }}>
                          {printSettings.qrCodeLabel}
                        </div>
                      )}
                    </div>
                  )}
                  {printSettings.footerText && (
                    <div style={{ fontSize: '0.7em', color: '#475569', whiteSpace: 'pre-line', lineHeight: 1.4 }}>
                      {printSettings.footerText}
                    </div>
                  )}
                </div>
              </div>

              <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '1rem' }}>
                *Tampilan di atas adalah pratinjau real-time hasil cetak fisik pada thermal printer.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Modal Test Print */}
      {testPrintModal && (
        <ThermalTicketModal
          ticket={{
            id: 'test_sample_007',
            ticketNumber: 'A-007',
            sequence: 7,
            clinicName: 'Poliklinik Umum',
            patientName: 'Pasien Umum (Sampel Uji Coba)',
            nik: '-',
            patientType: 'BPJS',
            createdAt: new Date().toISOString()
          }}
          hospital={{
            ...hospitalForm,
            logo: hospitalLogo,
            printSettings
          }}
          onClose={() => setTestPrintModal(false)}
        />
      )}

      {/* TAB 5: USER MANAGEMENT */}
      {activeTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Header & Role Info */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            <div style={{ background: '#ecfdf5', padding: '1rem', borderRadius: '14px', border: '1px solid #a7f3d0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#15803d', marginBottom: '4px' }}>
                <Ticket size={18} /> PENDAFTARAN
              </div>
              <div style={{ fontSize: '0.8rem', color: '#166534', lineHeight: 1.4 }}>
                Berhak membuka & mengoperasikan <strong>Layar Kiosk Pasien</strong> (Ambil Nomor Antrean).
              </div>
            </div>

            <div style={{ background: '#f0fdf4', padding: '1rem', borderRadius: '14px', border: '1px solid #bbf7d0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#16a34a', marginBottom: '4px' }}>
                <UserCheck size={18} /> POLIKLINIK
              </div>
              <div style={{ fontSize: '0.8rem', color: '#14532d', lineHeight: 1.4 }}>
                Berhak membuka <strong>Layar Petugas</strong> untuk memanggil & melayani antrean pasien poli.
              </div>
            </div>

            <div style={{ background: '#fefce8', padding: '1rem', borderRadius: '14px', border: '1px solid #fef08a' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#ca8a04', marginBottom: '4px' }}>
                <Shield size={18} /> FARMASI
              </div>
              <div style={{ fontSize: '0.8rem', color: '#854d0e', lineHeight: 1.4 }}>
                Berhak membuka <strong>Layar Petugas</strong> khusus bagian Farmasi & Depo Apotek.
              </div>
            </div>

            <div style={{ background: '#fef3c7', padding: '1rem', borderRadius: '14px', border: '1px solid #fde68a' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#d97706', marginBottom: '4px' }}>
                <ShieldCheck size={18} /> ADMINISTRATOR
              </div>
              <div style={{ fontSize: '0.8rem', color: '#78350f', lineHeight: 1.4 }}>
                Akses penuh mengubah semua data, pengaturan sistem, media TV, tiket, & pengguna.
              </div>
            </div>
          </div>

          <div className="admin-card">
            <div className="admin-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f172a' }}>Daftar Pengguna & Hak Akses</h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b' }}>Kelola akun yang berwenang membuka Kiosk, Layar Petugas, dan Back-Office</p>
              </div>

              <button
                className="btn-primary"
                onClick={handleOpenAddUser}
                style={{ padding: '0.65rem 1.25rem', fontSize: '0.9rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Plus size={18} /> Tambah Pengguna Baru
              </button>
            </div>

            {loadingUsers ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', fontWeight: '700' }}>
                Memuat data pengguna...
              </div>
            ) : (
              <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontWeight: '800' }}>
                      <th style={{ padding: '0.85rem 1rem' }}>Nama & Username</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Hak Akses Halaman (Multi-Page)</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Poli di Kiosk</th>
                      <th style={{ padding: '0.85rem 1rem' }}>Poli Dipanggil Petugas</th>
                      <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((u) => {
                      const userClinicIds = Array.isArray(u.assignedClinicIds) && u.assignedClinicIds.length > 0
                        ? u.assignedClinicIds
                        : (u.assignedClinicId ? u.assignedClinicId.split(',').map(s => s.trim()).filter(Boolean) : []);
                      const assignedClinics = clinicList.filter(c => userClinicIds.includes(c.id));

                      const kioskClinicIds = Array.isArray(u.assignedKioskClinicIds) && u.assignedKioskClinicIds.length > 0
                        ? u.assignedKioskClinicIds
                        : (u.assigned_kiosk_clinic_ids ? u.assigned_kiosk_clinic_ids.split(',').map(s => s.trim()).filter(Boolean) : []);
                      const kioskClinics = clinicList.filter(c => kioskClinicIds.includes(c.id));

                      const userPages = Array.isArray(u.allowedPages) && u.allowedPages.length > 0
                        ? u.allowedPages
                        : (u.allowed_pages ? u.allowed_pages.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) : (
                          u.role === 'ADMIN' ? ['kiosk', 'officer', 'tv', 'admin'] : (u.role === 'PENDAFTARAN' ? ['kiosk'] : ['officer'])
                        ));

                      const isCurrentUser = currentUser?.username === u.username;

                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ fontWeight: '800', color: '#1e293b' }}>
                              {u.name} {isCurrentUser && <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', padding: '2px 6px', borderRadius: '6px', marginLeft: '4px' }}>(Anda)</span>}
                            </div>
                            <div style={{ fontFamily: 'monospace', color: '#64748b', fontSize: '0.78rem' }}>
                              @{u.username}
                            </div>
                          </td>

                          {/* Akses Halaman (Multi-Page) */}
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                              {userPages.includes('kiosk') && (
                                <span style={{ fontSize: '0.74rem', fontWeight: '800', background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '8px', border: '1px solid #bfdbfe', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Ticket size={12} /> Kiosk
                                </span>
                              )}
                              {userPages.includes('officer') && (
                                <span style={{ fontSize: '0.74rem', fontWeight: '800', background: '#ecfdf5', color: '#15803d', padding: '3px 8px', borderRadius: '8px', border: '1px solid #a7f3d0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <UserCheck size={12} /> Petugas
                                </span>
                              )}
                              {userPages.includes('tv') && (
                                <span style={{ fontSize: '0.74rem', fontWeight: '800', background: '#fdf4ff', color: '#9333ea', padding: '3px 8px', borderRadius: '8px', border: '1px solid #f5d0fe', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <Tv size={12} /> TV
                                </span>
                              )}
                              {userPages.includes('admin') && (
                                <span style={{ fontSize: '0.74rem', fontWeight: '800', background: '#fef3c7', color: '#d97706', padding: '3px 8px', borderRadius: '8px', border: '1px solid #fde68a', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <LayoutDashboard size={12} /> Admin
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Poliklinik di Kiosk */}
                          <td style={{ padding: '0.85rem 1rem', color: '#475569' }}>
                            {kioskClinics.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '240px' }}>
                                {kioskClinics.map(c => (
                                  <span key={c.id} style={{ fontSize: '0.72rem', fontWeight: '800', background: '#fef3c7', color: '#b45309', padding: '2px 7px', borderRadius: '6px' }}>
                                    [{c.prefix}] {c.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: '#0d9488', fontSize: '0.78rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Check size={13} /> Semua Poliklinik
                              </span>
                            )}
                          </td>

                          {/* Pemanggilan di Layar Petugas */}
                          <td style={{ padding: '0.85rem 1rem', color: '#475569' }}>
                            {assignedClinics.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '240px' }}>
                                {assignedClinics.map(c => (
                                  <span key={c.id} style={{ fontSize: '0.72rem', fontWeight: '800', background: '#ecfdf5', color: '#15803d', padding: '2px 7px', borderRadius: '6px' }}>
                                    [{c.prefix}] {c.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: '#0d9488', fontSize: '0.78rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Check size={13} /> Semua Poliklinik
                              </span>
                            )}
                          </td>

                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '8px' }}>
                              <button
                                onClick={() => handleOpenEditUser(u)}
                                style={{
                                  padding: '5px 10px',
                                  background: '#f1f5f9',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  color: '#334155',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Edit2 size={14} /> Edit
                              </button>

                              <button
                                onClick={() => handleDeleteUser(u)}
                                disabled={isCurrentUser}
                                style={{
                                  padding: '5px 10px',
                                  background: isCurrentUser ? '#f8fafc' : '#fef2f2',
                                  border: isCurrentUser ? '1px solid #e2e8f0' : '1px solid #fecaca',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                  fontWeight: '700',
                                  cursor: isCurrentUser ? 'not-allowed' : 'pointer',
                                  color: isCurrentUser ? '#94a3b8' : '#b91c1c',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Trash2 size={14} /> Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Add/Edit User */}
      {userModalOpen && (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
          <div style={{
            background: 'white',
            borderRadius: '24px',
            width: '92%',
            maxWidth: '680px',
            padding: '2rem',
            boxShadow: '0 25px 60px rgba(0,0,0,0.25)',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '1.35rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>
                  {editingUser ? 'Edit Data & Hak Akses Pengguna' : 'Tambah Pengguna Baru'}
                </h3>
                <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '3px 0 0 0' }}>
                  Atur hak akses halaman, poliklinik di Kiosk, dan hak pemanggilan petugas
                </p>
              </div>
              <button
                onClick={() => setUserModalOpen(false)}
                style={{ background: '#f1f5f9', border: 'none', width: '32px', height: '32px', borderRadius: '50%', cursor: 'pointer', fontWeight: '800', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveUser} style={{ flex: 1, overflowY: 'auto', paddingRight: '4px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* 1. Informasi Akun */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Username {!editingUser && <span style={{ color: '#ef4444' }}>*</span>}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingUser)}
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                    placeholder="Contoh: petugas1"
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.9rem',
                      background: editingUser ? '#f1f5f9' : 'white'
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Nama Lengkap <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={userForm.name}
                    onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                    placeholder="Contoh: Siti Rahmawati, A.Md"
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '4px' }}>
                    {editingUser ? 'Password Baru (Kosongkan jika tidak diubah)' : 'Password Pengguna *'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder={editingUser ? '••••••••' : 'Minimal 6 karakter'}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* 2. Hak Akses Halaman (Multi-Page Permission) */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <label style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>
                      Hak Akses Halaman (1 Akun Bisa Akses Beberapa Page) <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Centang semua halaman yang diizinkan untuk dibuka oleh akun ini
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, allowedPages: ['kiosk', 'officer', 'tv', 'admin'] })}
                      style={{ background: 'none', border: 'none', color: '#15803d', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Pilih Semua
                    </button>
                    <span style={{ color: '#cbd5e1' }}>|</span>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, allowedPages: ['kiosk', 'officer'] })}
                      style={{ background: 'none', border: 'none', color: '#1d4ed8', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Kiosk + Petugas
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                  {[
                    { id: 'kiosk', label: 'Kiosk Pasien', desc: 'Layar antrean mandiri (ambil tiket)', icon: <Ticket size={18} color="#1d4ed8" /> },
                    { id: 'officer', label: 'Layar Petugas', desc: 'Pemanggilan antrean loket/poli/farmasi', icon: <UserCheck size={18} color="#15803d" /> },
                    { id: 'tv', label: 'Display TV', desc: 'Monitor tampilan TV ruang tunggu', icon: <Tv size={18} color="#9333ea" /> },
                    { id: 'admin', label: 'Back-Office Admin', desc: 'Akses penuh pengaturan sistem & laporan', icon: <LayoutDashboard size={18} color="#d97706" /> }
                  ].map((p) => {
                    const isChecked = (userForm.allowedPages || []).includes(p.id);
                    return (
                      <label
                        key={p.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: isChecked ? '#ffffff' : '#f1f5f9',
                          border: isChecked ? '2px solid #15803d' : '1px solid #e2e8f0',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const cur = userForm.allowedPages || [];
                            if (e.target.checked) {
                              setUserForm({ ...userForm, allowedPages: [...cur, p.id] });
                            } else {
                              setUserForm({ ...userForm, allowedPages: cur.filter(x => x !== p.id) });
                            }
                          }}
                          style={{ width: '18px', height: '18px', accentColor: '#15803d', cursor: 'pointer', marginTop: '2px' }}
                        />
                        <div>
                          <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {p.icon} {p.label}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
                            {p.desc}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 3. Pengaturan Kiosk (Poliklinik yang Muncul di Kiosk) */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <label style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Ticket size={16} style={{ color: '#1d4ed8' }} /> Poliklinik yang Muncul di Kiosk Pasien
                    </label>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Atur tombol poli apa saja yang ditampilkan saat Kiosk dibuka dengan akun ini
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, assignedKioskClinicIds: [] })}
                      style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Tampilkan Semua
                    </button>
                    <span style={{ color: '#cbd5e1' }}>|</span>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, assignedKioskClinicIds: clinicList.map(c => c.id) })}
                      style={{ background: 'none', border: 'none', color: '#15803d', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Centang Semua
                    </button>
                  </div>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: '8px',
                  maxHeight: '160px',
                  overflowY: 'auto',
                  padding: '10px',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px'
                }}>
                  {clinicList.map((cli) => {
                    const isChecked = (userForm.assignedKioskClinicIds || []).includes(cli.id);
                    return (
                      <label
                        key={cli.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 10px',
                          borderRadius: '8px',
                          background: isChecked ? '#eff6ff' : '#ffffff',
                          border: isChecked ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          fontWeight: isChecked ? '800' : '600',
                          color: isChecked ? '#1d4ed8' : '#334155'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const cur = userForm.assignedKioskClinicIds || [];
                            if (e.target.checked) {
                              setUserForm({ ...userForm, assignedKioskClinicIds: [...cur, cli.id] });
                            } else {
                              setUserForm({ ...userForm, assignedKioskClinicIds: cur.filter(id => id !== cli.id) });
                            }
                          }}
                          style={{ cursor: 'pointer', accentColor: '#2563eb', width: '16px', height: '16px' }}
                        />
                        <span>[{cli.prefix}] {cli.name}</span>
                      </label>
                    );
                  })}
                </div>

                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '6px' }}>
                  {(userForm.assignedKioskClinicIds || []).length === 0 ? (
                    <span style={{ color: '#0d9488', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Check size={13} /> Menampilkan Semua Poliklinik (Default Kiosk Lengkap)
                    </span>
                  ) : (
                    <span>Hanya <strong>{(userForm.assignedKioskClinicIds || []).length}</strong> poliklinik yang akan muncul di layar Kiosk.</span>
                  )}
                </div>
              </div>

              {/* 4. Pengaturan Pemanggilan (Poliklinik yang Berhak Dipanggil di Layar Petugas) */}
              <div style={{ background: '#f8fafc', padding: '1.1rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <label style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <UserCheck size={16} style={{ color: '#15803d' }} /> Poliklinik yang Berhak Dipanggil (Layar Petugas)
                    </label>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Batasi poli apa saja yang bisa dipilih dan dipanggil antreannya oleh petugas ini
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, assignedClinicIds: [] })}
                      style={{ background: 'none', border: 'none', color: '#0d9488', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Bisa Semua Poli
                    </button>
                    <span style={{ color: '#cbd5e1' }}>|</span>
                    <button
                      type="button"
                      onClick={() => setUserForm({ ...userForm, assignedClinicIds: clinicList.map(c => c.id) })}
                      style={{ background: 'none', border: 'none', color: '#15803d', fontSize: '0.75rem', fontWeight: '800', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Centang Semua
                    </button>
                  </div>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: '8px',
                  maxHeight: '160px',
                  overflowY: 'auto',
                  padding: '10px',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px'
                }}>
                  {clinicList.map((cli) => {
                    const isChecked = (userForm.assignedClinicIds || []).includes(cli.id);
                    return (
                      <label
                        key={cli.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 10px',
                          borderRadius: '8px',
                          background: isChecked ? '#ecfdf5' : '#ffffff',
                          border: isChecked ? '1.5px solid #15803d' : '1px solid #e2e8f0',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          fontWeight: isChecked ? '800' : '600',
                          color: isChecked ? '#166534' : '#334155'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const cur = userForm.assignedClinicIds || [];
                            if (e.target.checked) {
                              setUserForm({ ...userForm, assignedClinicIds: [...cur, cli.id] });
                            } else {
                              setUserForm({ ...userForm, assignedClinicIds: cur.filter(id => id !== cli.id) });
                            }
                          }}
                          style={{ cursor: 'pointer', accentColor: '#15803d', width: '16px', height: '16px' }}
                        />
                        <span>[{cli.prefix}] {cli.name}</span>
                      </label>
                    );
                  })}
                </div>

                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '6px' }}>
                  {(userForm.assignedClinicIds || []).length === 0 ? (
                    <span style={{ color: '#0d9488', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Check size={13} /> Akses Semua Poliklinik (Petugas dapat memanggil semua layanan tanpa batasan)
                    </span>
                  ) : (
                    <span>Petugas ini hanya berwenang memanggil antrean untuk <strong>{(userForm.assignedClinicIds || []).length}</strong> poliklinik terpilih.</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #e2e8f0' }}>
                <button
                  type="submit"
                  className="btn-primary"
                  style={{ flex: 1, padding: '0.85rem', borderRadius: '12px', fontSize: '0.95rem', fontWeight: '800' }}
                >
                  <Check size={18} /> {editingUser ? 'Simpan Perubahan Hak Akses' : 'Tambah Pengguna Baru'}
                </button>
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  style={{ padding: '0.85rem 1.25rem', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '12px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH LINK VIDEO PROMOSI */}
      {addVideoModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '540px', width: '92%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Film size={22} style={{ color: '#15803d' }} />
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800' }}>Tambah Video Promosi dari Link</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddVideoModalOpen(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmAddVideo} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  Judul Video Promosi
                </label>
                <input
                  type="text"
                  value={videoModalTitle}
                  onChange={(e) => setVideoModalTitle(e.target.value)}
                  placeholder="Contoh: Profil RSUD / Edukasi Pasien"
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '600' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '4px' }}>
                  URL Link Video (Mendukung YouTube / TikTok / Instagram / Google Drive / MP4)
                </label>
                <input
                  type="text"
                  value={videoModalUrl}
                  onChange={(e) => setVideoModalUrl(e.target.value)}
                  placeholder="https://www.youtube.com/... / https://vt.tiktok.com/... / https://www.instagram.com/reel/..."
                  required
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
                  Mendukung link YouTube biasa & Shorts, TikTok (link panjang atau vt.tiktok.com), Instagram (Reels & Post), Google Drive, atau link langsung file .mp4.
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <Clock size={16} /> Pengaturan Durasi Putar Video
                </label>
                <select
                  value={videoModalDuration}
                  onChange={(e) => setVideoModalDuration(e.target.value === 'custom' ? 'custom' : parseInt(e.target.value))}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700' }}
                >
                  <option value={0}>Putar Sampai Selesai (Otomatis - Tidak Terpotong)</option>
                  <option value={15}>15 detik</option>
                  <option value={20}>20 detik</option>
                  <option value={30}>30 detik</option>
                  <option value={45}>45 detik</option>
                  <option value={60}>60 detik (1 menit)</option>
                  <option value={90}>90 detik (1.5 menit)</option>
                  <option value={120}>120 detik (2 menit)</option>
                  <option value={180}>180 detik (3 menit)</option>
                  <option value={300}>300 detik (5 menit)</option>
                  <option value={600}>600 detik (10 menit)</option>
                  <option value={900}>900 detik (15 menit)</option>
                  <option value={1800}>1800 detik (30 menit)</option>
                  <option value="custom">Kustom (Ketik Detik Sendiri)...</option>
                </select>

                {videoModalDuration === 'custom' && (
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="number"
                      min="5"
                      max="7200"
                      value={customModalDuration}
                      onChange={(e) => setCustomModalDuration(e.target.value)}
                      placeholder="Contoh: 240 (untuk 4 menit)"
                      style={{ flex: 1, padding: '0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                    />
                    <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#475569' }}>Detik</span>
                  </div>
                )}

                <div style={{ fontSize: '0.75rem', color: '#15803d', background: '#ecfdf5', padding: '6px 10px', borderRadius: '6px', border: '1px solid #a7f3d0', marginTop: '6px', lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={14} /> <span><strong>Rekomendasi:</strong> Pilih <strong>"Putar Sampai Selesai (Otomatis)"</strong> agar video dari link YouTube / file video diputar penuh sampai video selesai tanpa terpotong di tengah jalan.</span>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <Volume2 size={16} style={{ color: '#15803d' }} /> Pengaturan Volume Suara Video
                </label>
                <select
                  value={videoModalVolume}
                  onChange={(e) => setVideoModalVolume(parseInt(e.target.value))}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700' }}
                >
                  <option value={30}>30% (Pelan - Sangat Direkomendasikan agar panggilan antrean jelas)</option>
                  <option value={50}>50% (Sedang)</option>
                  <option value={80}>80%</option>
                  <option value={100}>100% (Penuh / Normal)</option>
                  <option value={15}>15% (Sangat Pelan)</option>
                  <option value={0}>0% (Bisu / Mute)</option>
                </select>
                <div style={{ fontSize: '0.75rem', color: '#0369a1', background: '#f0f9ff', padding: '6px 10px', borderRadius: '6px', border: '1px solid #bae6fd', marginTop: '6px', lineHeight: 1.4 }}>
                  💡 <strong>Solusi Tabrakan Suara:</strong> Volume 30% atau mute disarankan agar suara video tidak bertabrakan dengan pengumuman nomor antrean di ruang tunggu.
                </div>
              </div>

              {/* Real-time Parser Badge & Preview */}
              {videoModalUrl.trim() && (() => {
                const parsed = parseVideoUrl(videoModalUrl);
                if (parsed.type === 'youtube') {
                  return (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', padding: '10px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <img src={parsed.thumbnailUrl} alt="YT" style={{ width: '60px', height: '36px', borderRadius: '4px', objectFit: 'cover' }} />
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Check size={15} color="#16a34a" /> Video YouTube Terdeteksi! (ID: {parsed.videoId})
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#7f1d1d' }}>
                          Akan diputar otomatis & looping di layar TV melalui pemutar resmi YouTube.
                        </div>
                      </div>
                    </div>
                  );
                } else if (parsed.type === 'tiktok') {
                  return (
                    <div style={{ background: '#090d16', border: '1px solid #25f4ee', padding: '10px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Film size={22} color="#25f4ee" />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#25f4ee', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Check size={15} color="#25f4ee" /> Video TikTok Terdeteksi!
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>
                          {parsed.videoId ? `ID: ${parsed.videoId}. ` : ''}Siap diputar di layar TV melalui pemutar resmi TikTok.
                        </div>
                      </div>
                    </div>
                  );
                } else if (parsed.type === 'instagram') {
                  return (
                    <div style={{ background: '#fdf2f8', border: '1px solid #fbcfe8', padding: '10px 14px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Video size={22} color="white" />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#be185d', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Check size={15} color="#be185d" /> Video Instagram (Reels/Post) Terdeteksi!
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#9d174d' }}>
                          Shortcode: {parsed.shortcode}. Akan diputar di layar TV melalui pemutar resmi Instagram.
                        </div>
                      </div>
                    </div>
                  );
                } else if (parsed.type === 'gdrive') {
                  return (
                    <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', padding: '10px 14px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0369a1', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={15} color="#0369a1" /> Video Google Drive Terdeteksi!
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#0c4a6e' }}>
                        Pastikan link Google Drive sudah diatur publik ("Siapa saja yang memiliki link dapat melihat").
                      </div>
                    </div>
                  );
                } else {
                  return (
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '8px 12px', borderRadius: '8px', fontSize: '0.75rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Video size={16} /> Terdeteksi sebagai tautan langsung file video (.mp4 / .webm).
                    </div>
                  );
                }
              })()}

              <div style={{ display: 'flex', gap: '10px', marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  disabled={isResolvingVideo}
                  className="btn-primary"
                  style={{ flex: 1, padding: '0.85rem', borderRadius: '10px', fontSize: '0.95rem', fontWeight: '800' }}
                >
                  <Plus size={18} /> {isResolvingVideo ? 'Menghubungkan Link...' : 'Tambahkan ke Playlist'}
                </button>
                <button
                  type="button"
                  onClick={() => setAddVideoModalOpen(false)}
                  style={{ padding: '0.85rem 1.25rem', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '10px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB: KETERSEDIAAN TEMPAT TIDUR & RUANG RAWAT INAP */}
      {activeTab === 'beds' && (() => {
        const isKhanzaMode = bedConfig.source === 'khanza';
        const visibleBedsForKpi = isKhanzaMode ? bedsList.filter(b => !b.hidden) : bedsList;
        const hiddenCount = isKhanzaMode ? bedsList.filter(b => b.hidden).length : 0;
        const totalBedsCount = visibleBedsForKpi.reduce((acc, b) => acc + (Number(b.total) || 0), 0);
        const totalOccCount = visibleBedsForKpi.reduce((acc, b) => acc + (Number(b.occupied) || 0), 0);
        const totalAvailCount = visibleBedsForKpi.reduce((acc, b) => acc + (Number(b.available) || 0), 0);
        const currentBor = totalBedsCount > 0 ? ((totalOccCount / totalBedsCount) * 100).toFixed(1) : 0;

        const uniqueClasses = Array.from(new Set(bedsList.map(b => b.bedClass).filter(Boolean)));

        const filteredBedsList = bedsList.filter(b => {
          const matchClass = bedFilterClass === 'ALL' || (b.bedClass && b.bedClass.toLowerCase() === bedFilterClass.toLowerCase());
          const matchSearch = !bedSearch || 
            (b.roomName && b.roomName.toLowerCase().includes(bedSearch.toLowerCase())) ||
            (b.bedClass && b.bedClass.toLowerCase().includes(bedSearch.toLowerCase()));
          return matchClass && matchSearch;
        });

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Header Action Banner */}
            <div className="admin-card" style={{ border: '2px solid #86efac', background: 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ color: '#15803d', display: 'flex', alignItems: 'center', gap: '10px', margin: '0 0 4px 0' }}>
                    <BedDouble size={26} color="#15803d" /> Manajemen Ketersediaan Tempat Tidur & Ruang Rawat Inap
                  </h2>
                  <p style={{ margin: 0, color: '#475569', fontSize: '0.88rem' }}>
                    Atur nama ruangan/TT, kelas perawatan, jumlah terpakai, dan sisa kamar kosong. Data tersinkronisasi otomatis ke Layar Display Tempat Tidur.
                  </p>
                </div>

                {/* Main Action Buttons */}
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => window.open('/?view=beds', '_blank')}
                    className="btn-primary"
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                      color: 'white',
                      padding: '0.75rem 1.25rem',
                      borderRadius: '10px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
                      cursor: 'pointer'
                    }}
                    title="Buka tampilan layar informasi tempat tidur di tab baru"
                  >
                    <ExternalLink size={17} /> Buka Layar Display Tempat Tidur (Tab Baru)
                  </button>

                  <button
                    type="button"
                    onClick={() => window.open(`${window.location.protocol}//${window.location.hostname}:8080/beds.php`, '_blank')}
                    className="btn-primary"
                    style={{
                      background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                      color: 'white',
                      padding: '0.75rem 1.25rem',
                      borderRadius: '10px',
                      fontWeight: '800',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                      cursor: 'pointer'
                    }}
                    title="Buka tampilan versi PHP untuk Smart TV lawas (port 8080)"
                  >
                    <ExternalLink size={17} /> Buka Display Versi PHP (Smart TV)
                  </button>

                  {!isKhanzaMode && (
                    <button
                      type="button"
                      onClick={handleOpenAddBed}
                      className="btn-primary"
                      style={{
                        background: '#0d9488',
                        color: 'white',
                        padding: '0.75rem 1.2rem',
                        borderRadius: '10px',
                        fontWeight: '800',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer'
                      }}
                    >
                      <Plus size={17} /> Tambah Kamar / TT
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Sumber Data Switching Card (Lokal Editable vs SIMRS Khanza API) */}
            <div className="admin-card" style={{ border: '1px solid #cbd5e1', background: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: isKhanzaMode ? '1rem' : '0' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '800', color: '#0f172a', fontSize: '0.98rem' }}>
                    <Database size={18} color="#2563eb" /> Sumber Data Tempat Tidur
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '2px' }}>
                    {isKhanzaMode
                      ? `Mode Database SIMRS Khanza aktif (${visibleBedsForKpi.length} tampil, ${hiddenCount} disembunyikan).`
                      : 'Mode Database Lokal aktif — data dapat ditambah, diubah, dan di-update manual.'}
                  </div>
                </div>

                <div style={{ display: 'inline-flex', background: '#e2e8f0', padding: '4px', borderRadius: '10px', gap: '4px' }}>
                  <button
                    type="button"
                    disabled={bedConfigSaving}
                    onClick={() => handleSwitchBedSource('local')}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      fontWeight: '700',
                      fontSize: '0.83rem',
                      cursor: 'pointer',
                      background: !isKhanzaMode ? '#ffffff' : 'transparent',
                      color: !isKhanzaMode ? '#0f172a' : '#475569',
                      boxShadow: !isKhanzaMode ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    }}
                  >
                    Database Lokal (Editable)
                  </button>
                  <button
                    type="button"
                    disabled={bedConfigSaving}
                    onClick={() => handleSwitchBedSource('khanza')}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '8px',
                      border: 'none',
                      fontWeight: '700',
                      fontSize: '0.83rem',
                      cursor: 'pointer',
                      background: isKhanzaMode ? '#2563eb' : 'transparent',
                      color: isKhanzaMode ? '#ffffff' : '#475569',
                      boxShadow: isKhanzaMode ? '0 1px 3px rgba(37,99,235,0.3)' : 'none',
                    }}
                  >
                    Database SIMRS Khanza
                  </button>
                </div>
              </div>

              {isKhanzaMode && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Alamat IP / Host DB Khanza
                      </label>
                      <input
                        type="text"
                        placeholder="192.168.1.10"
                        value={bedConfig.dbHost}
                        onChange={(e) => setBedConfig(prev => ({ ...prev, dbHost: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Port MySQL
                      </label>
                      <input
                        type="text"
                        placeholder="3306"
                        value={bedConfig.dbPort}
                        onChange={(e) => setBedConfig(prev => ({ ...prev, dbPort: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Nama Database
                      </label>
                      <input
                        type="text"
                        placeholder="sik"
                        value={bedConfig.dbName}
                        onChange={(e) => setBedConfig(prev => ({ ...prev, dbName: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Username DB
                      </label>
                      <input
                        type="text"
                        placeholder="khanza_bed"
                        value={bedConfig.dbUser}
                        onChange={(e) => setBedConfig(prev => ({ ...prev, dbUser: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Password DB
                      </label>
                      <input
                        type="password"
                        placeholder="Password database Khanza"
                        value={bedConfig.dbPassword}
                        onChange={(e) => setBedConfig(prev => ({ ...prev, dbPassword: e.target.value }))}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      disabled={khanzaTesting || !bedConfig.dbHost.trim() || !bedConfig.dbName.trim() || !bedConfig.dbUser.trim()}
                      onClick={handleTestKhanzaConnection}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontWeight: '700',
                        fontSize: '0.83rem',
                        cursor: 'pointer',
                      }}
                    >
                      {khanzaTesting ? 'Menguji...' : 'Tes Koneksi'}
                    </button>
                    <button
                      type="button"
                      disabled={bedConfigSaving || !bedConfig.dbHost.trim() || !bedConfig.dbName.trim() || !bedConfig.dbUser.trim()}
                      onClick={() => saveBedConfig(bedConfig, 'Konfigurasi database Khanza disimpan & disinkronkan.')}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '8px',
                        border: 'none',
                        background: '#2563eb',
                        color: '#ffffff',
                        fontWeight: '700',
                        fontSize: '0.83rem',
                        cursor: 'pointer',
                      }}
                    >
                      {bedConfigSaving ? 'Menyimpan...' : 'Simpan & Sinkronkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchBeds(true)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        fontWeight: '700',
                        fontSize: '0.83rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      <RefreshCw size={14} /> Refresh Data
                    </button>
                  </div>

                  {khanzaStatus && (
                    <div style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      fontSize: '0.83rem',
                      fontWeight: '600',
                      background: khanzaStatus.type === 'success' ? '#ecfdf5' : '#fef2f2',
                      color: khanzaStatus.type === 'success' ? '#15803d' : '#dc2626',
                      border: `1px solid ${khanzaStatus.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                    }}>
                      {khanzaStatus.message}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* KPI Summary Cards */}
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#0284c7' }}>
                  <BedDouble size={26} />
                </div>
                <div className="stat-info">
                  <div className="stat-label">Total Kapasitas TT</div>
                  <div className="stat-value">{totalBedsCount} <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Tempat Tidur</span></div>
                  <div className="stat-sub">Dari {visibleBedsForKpi.length} ruang tampil</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#ea580c' }}>
                  <Activity size={26} />
                </div>
                <div className="stat-info">
                  <div className="stat-label">Jumlah Terpakai</div>
                  <div className="stat-value" style={{ color: '#c2410c' }}>{totalOccCount} <span style={{ fontSize: '0.9rem', color: '#9a3412' }}>Terisi</span></div>
                  <div className="stat-sub">Pasien sedang dirawat</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#16a34a' }}>
                  <CheckCircle2 size={26} />
                </div>
                <div className="stat-info">
                  <div className="stat-label">Sisa / Tersedia</div>
                  <div className="stat-value" style={{ color: '#15803d' }}>{totalAvailCount} <span style={{ fontSize: '0.9rem', color: '#166534' }}>Kosong</span></div>
                  <div className="stat-sub">Siap menerima pasien baru</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon" style={{ background: '#9333ea' }}>
                  <Layers size={26} />
                </div>
                <div className="stat-info">
                  <div className="stat-label">Tingkat Keterisian (BOR)</div>
                  <div className="stat-value" style={{ color: currentBor > 85 ? '#dc2626' : currentBor > 70 ? '#d97706' : '#15803d' }}>
                    {currentBor}%
                  </div>
                  <div className="stat-sub">Bed Occupancy Rate</div>
                </div>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="admin-card" style={{ padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setBedFilterClass('ALL')}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      border: bedFilterClass === 'ALL' ? '2px solid #15803d' : '1px solid #cbd5e1',
                      background: bedFilterClass === 'ALL' ? '#ecfdf5' : '#f8fafc',
                      color: bedFilterClass === 'ALL' ? '#15803d' : '#475569',
                      cursor: 'pointer'
                    }}
                  >
                    Semua Kelas ({bedsList.length})
                  </button>

                  {uniqueClasses.map(cls => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => setBedFilterClass(cls)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '8px',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        border: bedFilterClass === cls ? '2px solid #15803d' : '1px solid #cbd5e1',
                        background: bedFilterClass === cls ? '#ecfdf5' : '#f8fafc',
                        color: bedFilterClass === cls ? '#15803d' : '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      {cls}
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative', minWidth: '240px' }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    placeholder="Cari ruang / nama TT..."
                    value={bedSearch}
                    onChange={(e) => setBedSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 10px 7px 32px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Bed List Table */}
            <div className="admin-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#1e293b' }}>
                  Daftar Ruang & Tempat Tidur ({filteredBedsList.length})
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  {isKhanzaMode
                    ? <>Klik tombol <strong>Sembunyikan / Tampilkan</strong> untuk memilih ruangan yang tampil di TV</>
                    : <>Gunakan tombol <strong>[-]</strong> dan <strong>[+]</strong> untuk penyesuaian cepat jumlah pasien</>}
                </span>
              </div>

              {filteredBedsList.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  <BedDouble size={40} color="#94a3b8" style={{ margin: '0 auto 8px auto' }} />
                  <p>Tidak ada data kamar / tempat tidur yang sesuai filter.</p>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="table-custom">
                    <thead>
                      <tr>
                        <th>Urutan</th>
                        <th>Nama Ruangan / Tempat Tidur</th>
                        <th>Kelas</th>
                        <th>Kategori</th>
                        <th>Total TT</th>
                        <th>Jumlah Terpakai</th>
                        <th>Sisa (Kosong)</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'center' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredBedsList.map((bed, idx) => {
                        const total = Number(bed.total) || 0;
                        const occ = Number(bed.occupied) || 0;
                        const avail = Number(bed.available) || 0;
                        const isFull = avail <= 0;
                        const isHidden = Boolean(bed.hidden);

                        return (
                          <tr key={bed.id} style={isHidden ? { opacity: 0.55, background: '#f8fafc' } : undefined}>
                            <td style={{ fontWeight: '700', color: '#64748b', width: '50px' }}>
                              #{bed.sortOrder || idx + 1}
                            </td>
                            <td>
                              <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>{bed.roomName}</span>
                                {isHidden && (
                                  <span style={{
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    fontSize: '0.7rem',
                                    fontWeight: '700',
                                    background: '#e2e8f0',
                                    color: '#475569'
                                  }}>
                                    Disembunyikan
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span style={{
                                padding: '3px 10px',
                                borderRadius: '6px',
                                fontSize: '0.75rem',
                                fontWeight: '800',
                                background: '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                color: '#1e293b'
                              }}>
                                {bed.bedClass}
                              </span>
                            </td>
                            <td>
                              <span style={{
                                fontSize: '0.75rem',
                                fontWeight: '700',
                                color: bed.gender === 'Pria' ? '#2563eb' : bed.gender === 'Wanita' ? '#db2777' : '#475569'
                              }}>
                                {bed.gender || 'Semua'}
                              </span>
                            </td>
                            <td style={{ fontWeight: '800', color: '#334155' }}>
                              {total} TT
                            </td>
                            <td>
                              {/* Quick Occ Counter */}
                              {isKhanzaMode ? (
                                <span style={{
                                  fontWeight: '900',
                                  fontSize: '1rem',
                                  color: '#c2410c',
                                  background: '#fff7ed',
                                  padding: '2px 10px',
                                  borderRadius: '6px'
                                }}>
                                  {occ}
                                </span>
                              ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleQuickUpdateBed(bed, -1, 0)}
                                  disabled={occ <= 0}
                                  style={{
                                    width: '26px',
                                    height: '26px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    cursor: occ <= 0 ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#64748b'
                                  }}
                                  title="Kurangi 1 Pasien Terpakai"
                                >
                                  <Minus size={12} />
                                </button>
                                <span style={{
                                  fontWeight: '900',
                                  fontSize: '1rem',
                                  color: '#c2410c',
                                  minWidth: '28px',
                                  textAlign: 'center',
                                  background: '#fff7ed',
                                  padding: '2px 6px',
                                  borderRadius: '6px'
                                }}>
                                  {occ}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickUpdateBed(bed, 1, 0)}
                                  style={{
                                    width: '26px',
                                    height: '26px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#64748b'
                                  }}
                                  title="Tambah 1 Pasien Terpakai"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                              )}
                            </td>
                            <td>
                              {/* Quick Avail Counter */}
                              {isKhanzaMode ? (
                                <span style={{
                                  fontWeight: '900',
                                  fontSize: '1rem',
                                  color: isFull ? '#dc2626' : '#15803d',
                                  background: isFull ? '#fef2f2' : '#ecfdf5',
                                  padding: '2px 10px',
                                  borderRadius: '6px'
                                }}>
                                  {avail}
                                </span>
                              ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleQuickUpdateBed(bed, 0, -1)}
                                  disabled={avail <= 0}
                                  style={{
                                    width: '26px',
                                    height: '26px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    cursor: avail <= 0 ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#64748b'
                                  }}
                                  title="Kurangi 1 Kamar Kosong"
                                >
                                  <Minus size={12} />
                                </button>
                                <span style={{
                                  fontWeight: '900',
                                  fontSize: '1rem',
                                  color: isFull ? '#dc2626' : '#15803d',
                                  minWidth: '28px',
                                  textAlign: 'center',
                                  background: isFull ? '#fef2f2' : '#ecfdf5',
                                  padding: '2px 6px',
                                  borderRadius: '6px'
                                }}>
                                  {avail}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickUpdateBed(bed, 0, 1)}
                                  style={{
                                    width: '26px',
                                    height: '26px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    background: '#f8fafc',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#64748b'
                                  }}
                                  title="Tambah 1 Kamar Kosong"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                              )}
                            </td>
                            <td>
                              {isFull ? (
                                <span style={{
                                  padding: '4px 10px',
                                  borderRadius: '20px',
                                  fontSize: '0.75rem',
                                  fontWeight: '800',
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}>
                                  <AlertTriangle size={12} /> PENUH
                                </span>
                              ) : (
                                <span style={{
                                  padding: '4px 10px',
                                  borderRadius: '20px',
                                  fontSize: '0.75rem',
                                  fontWeight: '800',
                                  background: '#ecfdf5',
                                  color: '#15803d',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}>
                                  <CheckCircle2 size={12} /> TERSEDIA {avail}
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {isKhanzaMode ? (
                                <button
                                  type="button"
                                  disabled={bedConfigSaving}
                                  onClick={() => handleToggleBedHidden(bed.id)}
                                  style={{
                                    background: isHidden ? '#ecfdf5' : '#f1f5f9',
                                    border: `1px solid ${isHidden ? '#a7f3d0' : '#cbd5e1'}`,
                                    borderRadius: '6px',
                                    padding: '5px 10px',
                                    cursor: 'pointer',
                                    color: isHidden ? '#15803d' : '#475569',
                                    fontWeight: '700',
                                    fontSize: '0.78rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                  title={isHidden ? 'Tampilkan kembali di layar TV' : 'Sembunyikan dari layar TV'}
                                >
                                  {isHidden ? <><Eye size={14} /> Tampilkan</> : <><EyeOff size={14} /> Sembunyikan</>}
                                </button>
                              ) : (
                              <div style={{ display: 'inline-flex', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditBed(bed)}
                                  style={{
                                    background: '#f1f5f9',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    cursor: 'pointer',
                                    color: '#0f172a'
                                  }}
                                  title="Edit Kamar & Angka TT"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBed(bed)}
                                  style={{
                                    background: '#fee2e2',
                                    border: '1px solid #fecaca',
                                    borderRadius: '6px',
                                    padding: '5px 8px',
                                    cursor: 'pointer',
                                    color: '#dc2626'
                                  }}
                                  title="Hapus Data Kamar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Tambah / Edit Kamar / TT */}
            {bedModalOpen && (
              <div 
                className="modal-overlay" 
                style={{ 
                  zIndex: 2500,
                  backdropFilter: 'blur(8px)',
                  background: 'rgba(15, 23, 42, 0.72)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '1rem'
                }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setBedModalOpen(false);
                }}
              >
                <div 
                  className="modal-content" 
                  style={{ 
                    maxWidth: '560px',
                    width: '100%',
                    background: '#ffffff',
                    borderRadius: '20px',
                    boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(0, 0, 0, 0.06)',
                    padding: '1.75rem 2rem',
                    border: '1px solid #e2e8f0',
                    boxSizing: 'border-box'
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', paddingBottom: '1rem', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '12px',
                        background: '#ecfdf5',
                        border: '1.5px solid #a7f3d0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#059669',
                        boxShadow: '0 2px 6px rgba(5, 150, 105, 0.12)',
                        flexShrink: 0
                      }}>
                        <BedDouble size={26} />
                      </div>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '800', color: '#0f172a' }}>
                          {editingBed ? 'Edit Data Kamar / Tempat Tidur' : 'Tambah Kamar / Tempat Tidur Baru'}
                        </h3>
                        <p style={{ margin: '3px 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                          Kelola kapasitas tempat tidur dan status keterisian rawat inap
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBedModalOpen(false)}
                      title="Tutup Modal"
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        cursor: 'pointer',
                        color: '#64748b',
                        width: '36px',
                        height: '36px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.15s',
                        flexShrink: 0
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#64748b'; }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <form onSubmit={handleSaveBed}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {/* Nama Ruangan */}
                      <div>
                        <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                          Nama Ruangan / Bangsal / Tempat Tidur <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={bedForm.roomName}
                          onChange={(e) => setBedForm({ ...bedForm, roomName: e.target.value })}
                          placeholder="Contoh: Ruang Melati 01, Paviliun Cempaka, ICU"
                          style={{
                            width: '100%',
                            padding: '0.75rem 0.9rem',
                            borderRadius: '10px',
                            border: '1.5px solid #cbd5e1',
                            fontSize: '0.92rem',
                            color: '#0f172a',
                            background: '#f8fafc',
                            outline: 'none',
                            boxSizing: 'border-box'
                          }}
                        />
                      </div>

                      {/* Kelas Perawatan & Kategori Gender */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                            Kelas Perawatan <span style={{ color: '#ef4444' }}>*</span>
                          </label>
                          <select
                            value={bedForm.bedClass}
                            onChange={(e) => setBedForm({ ...bedForm, bedClass: e.target.value })}
                            style={{
                              width: '100%',
                              padding: '0.75rem 0.9rem',
                              borderRadius: '10px',
                              border: '1.5px solid #cbd5e1',
                              fontSize: '0.92rem',
                              color: '#0f172a',
                              background: '#f8fafc',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                          >
                            <option value="VVIP">VVIP</option>
                            <option value="VIP">VIP</option>
                            <option value="Kelas 1">Kelas 1</option>
                            <option value="Kelas 2">Kelas 2</option>
                            <option value="Kelas 3">Kelas 3</option>
                            <option value="ICU">ICU (Intensive Care)</option>
                            <option value="NICU/PICU">NICU / PICU</option>
                            <option value="Isolasi">Isolasi</option>
                            <option value="CUSTOM">+ Lainnya (Ketik Manual)...</option>
                          </select>
                        </div>

                        <div>
                          <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '6px' }}>
                            Kategori Gender / Pasien
                          </label>
                          <select
                            value={bedForm.gender}
                            onChange={(e) => setBedForm({ ...bedForm, gender: e.target.value })}
                            style={{
                              width: '100%',
                              padding: '0.75rem 0.9rem',
                              borderRadius: '10px',
                              border: '1.5px solid #cbd5e1',
                              fontSize: '0.92rem',
                              color: '#0f172a',
                              background: '#f8fafc',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                          >
                            <option value="Semua">Semua / Campur</option>
                            <option value="Pria">Khusus Pria</option>
                            <option value="Wanita">Khusus Wanita</option>
                          </select>
                        </div>
                      </div>

                      {/* Custom Class Input if CUSTOM selected */}
                      {bedForm.bedClass === 'CUSTOM' && (
                        <div>
                          <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                            Ketik Nama Kelas Kustom <span style={{ color: '#ef4444' }}>*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={bedForm.customClass}
                            onChange={(e) => setBedForm({ ...bedForm, customClass: e.target.value })}
                            placeholder="Contoh: HCU, Perinatologi, Ruang Bersalin"
                            style={{
                              width: '100%',
                              padding: '0.75rem 0.9rem',
                              borderRadius: '10px',
                              border: '1.5px solid #cbd5e1',
                              fontSize: '0.92rem',
                              color: '#0f172a',
                              background: '#f8fafc',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                          />
                        </div>
                      )}

                      {/* Kalkulasi Jumlah Tempat Tidur */}
                      <div style={{
                        background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
                        padding: '1.1rem',
                        borderRadius: '14px',
                        border: '1.5px solid #e2e8f0',
                        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.03)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <span style={{ fontSize: '0.84rem', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Activity size={15} color="#15803d" />
                            Kalkulasi Kapasitas Tempat Tidur
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
                            Otomatis Dihitung
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                          {/* Terpakai */}
                          <div style={{ background: '#ffffff', padding: '10px', borderRadius: '10px', border: '1.5px solid #fed7aa', boxShadow: '0 1px 3px rgba(234, 88, 12, 0.08)' }}>
                            <label style={{ fontSize: '0.74rem', fontWeight: '800', color: '#c2410c', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                              Terpakai
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={bedForm.occupied}
                              onChange={(e) => {
                                const occ = Math.max(0, parseInt(e.target.value) || 0);
                                const tot = Math.max(occ, parseInt(bedForm.total) || (occ + bedForm.available));
                                const avail = Math.max(0, tot - occ);
                                setBedForm({ ...bedForm, occupied: occ, available: avail, total: tot });
                              }}
                              style={{
                                width: '100%',
                                padding: '0.5rem',
                                borderRadius: '8px',
                                border: '1px solid #fdba74',
                                fontSize: '1.15rem',
                                fontWeight: '800',
                                color: '#c2410c',
                                background: '#fff7ed',
                                textAlign: 'center',
                                outline: 'none',
                                boxSizing: 'border-box'
                              }}
                            />
                            <div style={{ fontSize: '0.68rem', color: '#9a3412', textAlign: 'center', marginTop: '4px' }}>Pasien Rawat</div>
                          </div>

                          {/* Sisa (Tersedia) */}
                          <div style={{ background: '#ffffff', padding: '10px', borderRadius: '10px', border: '1.5px solid #bbf7d0', boxShadow: '0 1px 3px rgba(22, 163, 74, 0.08)' }}>
                            <label style={{ fontSize: '0.74rem', fontWeight: '800', color: '#15803d', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                              Sisa Kosong
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={bedForm.available}
                              onChange={(e) => {
                                const avail = Math.max(0, parseInt(e.target.value) || 0);
                                const occ = Math.max(0, parseInt(bedForm.occupied) || 0);
                                setBedForm({ ...bedForm, available: avail, total: (occ + avail) });
                              }}
                              style={{
                                width: '100%',
                                padding: '0.5rem',
                                borderRadius: '8px',
                                border: '1px solid #86efac',
                                fontSize: '1.15rem',
                                fontWeight: '800',
                                color: '#15803d',
                                background: '#f0fdf4',
                                textAlign: 'center',
                                outline: 'none',
                                boxSizing: 'border-box'
                              }}
                            />
                            <div style={{ fontSize: '0.68rem', color: '#166534', textAlign: 'center', marginTop: '4px' }}>Siap Pakai</div>
                          </div>

                          {/* Total Kapasitas */}
                          <div style={{ background: '#ffffff', padding: '10px', borderRadius: '10px', border: '1.5px solid #bae6fd', boxShadow: '0 1px 3px rgba(3, 105, 161, 0.08)' }}>
                            <label style={{ fontSize: '0.74rem', fontWeight: '800', color: '#0369a1', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                              Total Kapasitas
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={bedForm.total}
                              onChange={(e) => {
                                const tot = Math.max(0, parseInt(e.target.value) || 0);
                                const occ = Math.min(tot, Math.max(0, parseInt(bedForm.occupied) || 0));
                                const avail = Math.max(0, tot - occ);
                                setBedForm({ ...bedForm, total: tot, occupied: occ, available: avail });
                              }}
                              style={{
                                width: '100%',
                                padding: '0.5rem',
                                borderRadius: '8px',
                                border: '1px solid #7dd3fc',
                                fontSize: '1.15rem',
                                fontWeight: '800',
                                color: '#0369a1',
                                background: '#f0f9ff',
                                textAlign: 'center',
                                outline: 'none',
                                boxSizing: 'border-box'
                              }}
                            />
                            <div style={{ fontSize: '0.68rem', color: '#075985', textAlign: 'center', marginTop: '4px' }}>Total Ranjang</div>
                          </div>
                        </div>

                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '8px', textAlign: 'center' }}>
                          💡 <em>Total Kapasitas = Jumlah Terpakai + Sisa Kosong</em>
                        </div>
                      </div>

                      {/* Urutan */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                        <div>
                          <label style={{ fontSize: '0.84rem', fontWeight: '700', color: '#334155', display: 'block' }}>
                            Urutan Tampilan di Layar
                          </label>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            Nomor urut tampil di TV Display / Kiosk
                          </span>
                        </div>
                        <input
                          type="number"
                          value={bedForm.sortOrder}
                          onChange={(e) => setBedForm({ ...bedForm, sortOrder: parseInt(e.target.value) || 0 })}
                          style={{
                            width: '80px',
                            padding: '0.5rem 0.6rem',
                            borderRadius: '8px',
                            border: '1.5px solid #cbd5e1',
                            fontSize: '0.92rem',
                            fontWeight: '700',
                            textAlign: 'center',
                            background: '#ffffff',
                            color: '#0f172a'
                          }}
                        />
                      </div>
                    </div>

                    {/* Modal Footer */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid #f1f5f9' }}>
                      {editingBed && (
                        <button
                          type="button"
                          onClick={() => {
                            setBedToDelete(editingBed);
                          }}
                          style={{
                            padding: '0.75rem 1.2rem',
                            background: '#fee2e2',
                            border: '1px solid #fecaca',
                            borderRadius: '10px',
                            fontWeight: '700',
                            fontSize: '0.88rem',
                            color: '#dc2626',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            marginRight: 'auto'
                          }}
                        >
                          <Trash2 size={15} /> Hapus Kamar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setBedModalOpen(false)}
                        style={{
                          padding: '0.75rem 1.4rem',
                          background: '#f1f5f9',
                          border: '1px solid #cbd5e1',
                          borderRadius: '10px',
                          fontWeight: '700',
                          fontSize: '0.9rem',
                          color: '#475569',
                          cursor: 'pointer',
                          transition: 'all 0.15s'
                        }}
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={bedSaving}
                        style={{
                          padding: '0.75rem 1.6rem',
                          background: 'linear-gradient(135deg, #16a34a, #15803d)',
                          border: 'none',
                          borderRadius: '10px',
                          fontWeight: '800',
                          fontSize: '0.9rem',
                          color: '#ffffff',
                          cursor: bedSaving ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)',
                          transition: 'all 0.15s'
                        }}
                      >
                        {bedSaving ? (
                          <>
                            <RefreshCw size={16} className="animate-spin" />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={18} />
                            <span>{editingBed ? 'Simpan Perubahan' : 'Tambahkan Kamar'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 6: SHIFT RESET */}
      {activeTab === 'reset' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Card Status Auto-Reset Harian (Tengah Malam) */}
          <div className="admin-card" style={{ border: '2px solid #86efac', background: '#f0fdf4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '0.75rem' }}>
              <div style={{ background: '#dcfce7', padding: '10px', borderRadius: '12px', color: '#16a34a', display: 'flex' }}>
                <ShieldCheck size={28} />
              </div>
              <div>
                <h3 style={{ margin: 0, color: '#15803d', fontSize: '1.15rem' }}>
                  Auto-Reset Pergantian Hari: <span style={{ background: '#22c55e', color: 'white', padding: '3px 10px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: '800' }}>AKTIF OTOMATIS</span>
                </h3>
                <p style={{ margin: '3px 0 0 0', color: '#166534', fontSize: '0.9rem' }}>
                  Sistem otomatis me-reset antrean setiap pergantian hari pukul <strong>00:00:00 WIB</strong>
                </p>
              </div>
            </div>
            <p style={{ color: '#166534', fontSize: '0.92rem', lineHeight: '1.6', margin: 0 }}>
              Setiap kali tanggal berganti ke hari baru, sistem server secara otomatis mengarsipkan seluruh antrean hari kemarin ke tabel <strong>Riwayat Antrean (History)</strong> dan memulai nomor antrean hari baru kembali dari nomor <strong>001</strong> untuk seluruh poliklinik. Seluruh layar TV Display, Kiosk Mandiri, dan Konsol Petugas akan tersinkronisasi bersih tanpa memerlukan klik manual dari administrator.
            </p>
          </div>

          {/* Card Manual Reset Shift Operasional */}
          <div className="admin-card" style={{ border: '2px solid #fca5a5', background: '#fff5f5' }}>
            <div className="admin-card-header">
              <h2 style={{ color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <RefreshCw size={24} /> Reset Shift Antrean Manual (CSH 01)
              </h2>
            </div>
            <p style={{ color: '#7f1d1d', marginBottom: '1.25rem', lineHeight: '1.6' }}>
              Tombol reset shift di bawah ini digunakan apabila rumah sakit memberlakukan pergantian shift kerja di hari yang sama (contoh: <strong>Shift Pagi</strong> berganti ke <strong>Shift Siang/Sore</strong>) dan ingin mengarsipkan antrean yang masih aktif saat ini lalu mengulang nomor tiket kembali mulai dari nomor <strong>001</strong>.
            </p>

            {/* Statistik Antrean Hari Ini Yang Akan Terpengaruh */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #fed7aa', textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', color: '#9a3412', fontWeight: '600' }}>Antrean Menunggu</div>
                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#c2410c' }}>{totalWaiting}</div>
                <div style={{ fontSize: '0.75rem', color: '#9a3412' }}>Pasien dalam antrean</div>
              </div>
              <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #bfdbfe', textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', color: '#1e40af', fontWeight: '600' }}>Sedang Dilayani/Dipanggil</div>
                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#2563eb' }}>
                  {todayTickets.filter(t => t.status === 'CALLED' || t.status === 'SERVING').length}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#1e40af' }}>Pasien di poliklinik</div>
              </div>
              <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', color: '#166534', fontWeight: '600' }}>Telah Selesai Dilayani</div>
                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#16a34a' }}>{totalCompleted}</div>
                <div style={{ fontSize: '0.75rem', color: '#166534' }}>Pasien hari ini</div>
              </div>
              <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', color: '#475569', fontWeight: '600' }}>Total Tiket Hari Ini</div>
                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: '#0f172a' }}>{totalTaken}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Akan diarsipkan ke riwayat</div>
              </div>
            </div>

            <button 
              className="btn-danger" 
              style={{ 
                padding: '0.9rem 1.8rem', 
                fontSize: '1.05rem', 
                fontWeight: '800',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: isResettingShift ? 'not-allowed' : 'pointer',
                opacity: isResettingShift ? 0.7 : 1
              }} 
              onClick={handleTriggerShiftReset}
              disabled={isResettingShift}
            >
              <RefreshCw size={20} className={isResettingShift ? 'animate-spin' : ''} /> 
              {isResettingShift ? 'Sedang Memproses Reset...' : 'Jalankan Reset Shift Antrean Sekarang'}
            </button>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset Shift Antrean */}
      {showResetConfirmModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '520px', border: '2px solid #ef4444' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.25rem', color: '#b91c1c' }}>
              <div style={{ background: '#fee2e2', padding: '10px', borderRadius: '50%', display: 'flex' }}>
                <AlertTriangle size={32} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem' }}>Konfirmasi Reset Shift Antrean</h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>Tindakan ini akan mempengaruhi seluruh antrean aktif</p>
              </div>
            </div>

            <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: '10px', padding: '1rem', marginBottom: '1.5rem', fontSize: '0.95rem', color: '#7f1d1d', lineHeight: '1.6' }}>
              <p style={{ margin: '0 0 0.75rem 0' }}>
                Apakah Anda yakin ingin melakukan <strong>RESET SHIFT ANTREAN</strong> sekarang?
              </p>
              <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.9rem' }}>
                <li>Seluruh antrean aktif hari ini (<strong>{totalTaken} tiket</strong>) akan dipindahkan ke tabel <strong>Riwayat Laporan</strong>.</li>
                <li>Panggilan pada layar TV Display dan konsol petugas akan di-bersihkan.</li>
                <li>Nomor tiket pendaftaran berikutnya akan kembali dimulai dari <strong>001</strong>.</li>
              </ul>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowResetConfirmModal(false)}
                disabled={isResettingShift}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '600' }}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleExecuteShiftReset}
                disabled={isResettingShift}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <RefreshCw size={18} className={isResettingShift ? 'animate-spin' : ''} />
                {isResettingShift ? 'Memproses Reset...' : 'Ya, Reset Shift Sekarang (001)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Kamar / Tempat Tidur */}
      {bedToDelete && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: '480px', border: '2px solid #ef4444' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.25rem', color: '#b91c1c' }}>
              <div style={{ background: '#fee2e2', padding: '10px', borderRadius: '50%', display: 'flex' }}>
                <Trash2 size={28} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800' }}>Konfirmasi Hapus Kamar</h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>Hapus data tempat tidur & ruang rawat inap</p>
              </div>
            </div>

            <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: '10px', padding: '1rem', marginBottom: '1.5rem', fontSize: '0.92rem', color: '#7f1d1d', lineHeight: '1.6' }}>
              <p style={{ margin: '0 0 0.5rem 0' }}>
                Yakin ingin menghapus data tempat tidur <strong>'{bedToDelete.roomName}'</strong> ({bedToDelete.bedClass})?
              </p>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#991b1b' }}>
                Ruangan ini tidak akan lagi ditampilkan pada Layar Display Ketersediaan Kamar Rumah Sakit.
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setBedToDelete(null)}
                disabled={bedDeleting}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '600' }}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleConfirmDeleteBed}
                disabled={bedDeleting}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Trash2 size={16} />
                {bedDeleting ? 'Menghapus...' : 'Ya, Hapus Data Kamar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Pengguna */}
      {userToDelete && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal-content" style={{ maxWidth: '480px', border: '2px solid #ef4444' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.25rem', color: '#b91c1c' }}>
              <div style={{ background: '#fee2e2', padding: '10px', borderRadius: '50%', display: 'flex' }}>
                <Trash2 size={28} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800' }}>Konfirmasi Hapus Pengguna</h3>
                <p style={{ margin: '3px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>Hapus akun akses petugas / admin</p>
              </div>
            </div>

            <div style={{ background: '#fff5f5', border: '1px solid #fecaca', borderRadius: '10px', padding: '1rem', marginBottom: '1.5rem', fontSize: '0.92rem', color: '#7f1d1d', lineHeight: '1.6' }}>
              Apakah Anda yakin ingin menghapus pengguna <strong>"{userToDelete.name}"</strong> (Username: <code>{userToDelete.username}</code>)?
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setUserToDelete(null)}
                disabled={userDeleting}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '600' }}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={handleConfirmDeleteUser}
                disabled={userDeleting}
                style={{ padding: '0.75rem 1.4rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Trash2 size={16} />
                {userDeleting ? 'Menghapus...' : 'Ya, Hapus Pengguna'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
